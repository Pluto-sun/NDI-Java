package com.pluto.ndi.feedback.service;

import static com.pluto.ndi.documents.service.ControlledScope.FEEDBACK_IMAGE;
import static com.pluto.ndi.shared.web.CommonErrorCode.*;

import com.pluto.ndi.documents.service.*;
import com.pluto.ndi.feedback.dto.FeedbackModels.*;
import com.pluto.ndi.feedback.entity.FeedbackEntity;
import com.pluto.ndi.feedback.repository.FeedbackRepository;
import com.pluto.ndi.identity.service.IdentityProfileService;
import com.pluto.ndi.identity.service.IdentityUserView;
import com.pluto.ndi.shared.audit.AuditWriter;
import com.pluto.ndi.shared.security.SecurityErrorCode;
import com.pluto.ndi.shared.security.SystemAdminAccess;
import com.pluto.ndi.shared.web.BusinessException;
import java.time.Clock;
import java.util.*;
import java.util.function.Function;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class FeedbackService {
    private static final int MAX_IMAGES = 5;
    private final FeedbackRepository rows;
    private final DocumentDirectory documents;
    private final SystemAdminAccess access;
    private final IdentityProfileService profiles;
    private final AuditWriter audit;
    private final Clock clock;

    public FeedbackService(FeedbackRepository rows, DocumentDirectory documents, SystemAdminAccess access,
                           IdentityProfileService profiles, AuditWriter audit, Clock clock) {
        this.rows = rows;
        this.documents = documents;
        this.access = access;
        this.profiles = profiles;
        this.audit = audit;
        this.clock = clock;
    }

    @Transactional
    public Reservation reserve(UUID actor) {
        var id = rows.save(new FeedbackEntity(actor, clock.instant())).id();
        audit.record(actor, "SYSTEM_FEEDBACK", id, "DRAFT_CREATED", Map.of());
        return new Reservation(id);
    }

    private FeedbackEntity draft(UUID actor, UUID id) {
        var row = rows.lockMine(id, actor).orElseThrow(() -> new BusinessException(NOT_FOUND));
        if (row.submittedAt() != null) throw new BusinessException(CONFLICT);
        return row;
    }

    private ControlledScope uploadScope(UUID actor, UUID id) {
        return new ControlledScope(FEEDBACK_IMAGE, id, key -> draft(actor, key).createdBy());
    }

    @Transactional
    public UploadIntent begin(UUID actor, UUID id, Upload body) {
        if (!body.isValidImage()) throw new BusinessException(INVALID_ARGUMENT);
        var intent = documents.beginUpload(uploadScope(actor, id), new UploadCommand(FEEDBACK_IMAGE,
                body.originalName(), body.mediaType(), body.byteSize(), body.sha256Hex()), MAX_IMAGES);
        audit.record(actor, "SYSTEM_FEEDBACK", id, "IMAGE_UPLOAD_STARTED", Map.of("documentId", intent.documentId()));
        return intent;
    }

    @Transactional
    public Image complete(UUID actor, UUID id, UUID documentId) {
        var scope = uploadScope(actor, id);
        // Resolving the scope locks the draft before checking for a replay.
        var existing = documents.listAvailable(scope).stream().filter(item -> item.id().equals(documentId)).findFirst();
        if (existing.isPresent()) return image(existing.get());
        var result = image(documents.completeUpload(scope, documentId));
        audit.record(actor, "SYSTEM_FEEDBACK", id, "IMAGE_UPLOADED", Map.of("documentId", documentId));
        return result;
    }

    @Transactional
    public void remove(UUID actor, UUID id, UUID documentId) {
        documents.delete(uploadScope(actor, id), documentId);
        audit.record(actor, "SYSTEM_FEEDBACK", id, "IMAGE_DELETED", Map.of("documentId", documentId));
    }

    @Transactional
    public Feedback submit(UUID actor, Submit body, String agent) {
        FeedbackEntity row;
        if (body.uploadId() == null) {
            row = new FeedbackEntity(actor, clock.instant());
        } else {
            row = draft(actor, body.uploadId());
            documents.requireComplete(bound(row), MAX_IMAGES);
        }
        row.submit(body.category(), body.content(), body.pagePath(), agent, clock.instant());
        rows.saveAndFlush(row);
        audit.record(actor, "SYSTEM_FEEDBACK", row.id(), "FEEDBACK_CREATED", Map.of());
        return mine(actor, row);
    }

    public Results<Feedback> listMine(UUID actor, int page, int size) {
        var result = rows.findByCreatedByAndDeletedAtIsNullAndSubmittedAtIsNotNullOrderBySubmittedAtDescIdDesc(
                actor, PageRequest.of(page, size));
        return results(result, row -> mine(actor, row));
    }

    public Feedback getMine(UUID actor, UUID id) {
        return mine(actor, own(actor, id));
    }

    private FeedbackEntity own(UUID actor, UUID id) {
        return rows.findByIdAndCreatedByAndDeletedAtIsNullAndSubmittedAtIsNotNull(id, actor)
                .orElseThrow(() -> new BusinessException(NOT_FOUND));
    }

    public DownloadIntent downloadMine(UUID actor, UUID id, UUID documentId) {
        return documents.download(new ControlledScope(FEEDBACK_IMAGE, id,
                key -> own(actor, key).createdBy()), documentId);
    }

    public Results<AdminFeedback> listAdmin(UUID actor, Filter filter, int page, int size) {
        requireAdmin(actor);
        var result = rows.search(filter.keyword(), filter.category(), filter.status(),
                filter.start(), filter.end(), PageRequest.of(page, size));
        var cache = new HashMap<UUID, Optional<IdentityUserView>>();
        return results(result, row -> admin(row, cache.computeIfAbsent(row.createdBy(), profiles::historicalProfile)));
    }

    public AdminFeedback getAdmin(UUID actor, UUID id) {
        requireAdmin(actor);
        var row = submitted(id);
        return admin(row, profiles.historicalProfile(row.createdBy()));
    }

    public DownloadIntent downloadAdmin(UUID actor, UUID id, UUID documentId) {
        return documents.download(new ControlledScope(FEEDBACK_IMAGE, id, key -> {
            requireAdmin(actor);
            return submitted(key).createdBy();
        }), documentId);
    }

    @Transactional
    public AdminFeedback handle(UUID actor, UUID id, Handle body) {
        requireAdmin(actor);
        var before = submitted(id);
        if (before.versionNo() != body.versionNo() || rows.handle(id, body.versionNo(), actor, clock.instant(), body.status(),
                body.replyPresent(), body.reply()) != 1) throw new BusinessException(CONFLICT);
        audit.record(actor, "SYSTEM_FEEDBACK", id, "FEEDBACK_HANDLED", Map.of(
                "previousStatus", Objects.toString(before.status(), "PENDING"),
                "status", Objects.toString(body.status(), "PENDING"),
                "replySaved", body.replyPresent(), "versionNo", body.versionNo() + 1));
        var row = submitted(id);
        return admin(row, profiles.historicalProfile(row.createdBy()));
    }

    @Transactional
    public void delete(UUID actor, UUID id, long version) {
        requireAdmin(actor);
        var row = submitted(id);
        if (row.versionNo() != version || rows.softDelete(id, version, actor, clock.instant()) != 1) throw new BusinessException(CONFLICT);
        documents.deleteScope(bound(row));
        audit.record(actor, "SYSTEM_FEEDBACK", id, "FEEDBACK_DELETED", Map.of("versionNo", version + 1));
    }

    private void requireAdmin(UUID actor) {
        if (!access.isSystemAdministrator(actor)) throw new BusinessException(SecurityErrorCode.FORBIDDEN);
    }

    private FeedbackEntity submitted(UUID id) {
        return rows.findByIdAndDeletedAtIsNullAndSubmittedAtIsNotNull(id)
                .orElseThrow(() -> new BusinessException(NOT_FOUND));
    }

    // 仅接受本事务已授权的父记录（包括刚通过版本校验的删除前快照）。
    private static ControlledScope bound(FeedbackEntity row) {
        return new ControlledScope(FEEDBACK_IMAGE, row.id(), key -> {
            if (!row.id().equals(key)) throw new BusinessException(NOT_FOUND);
            return row.createdBy();
        });
    }

    private Feedback mine(UUID actor, FeedbackEntity row) {
        if (!actor.equals(row.createdBy()) || row.submittedAt() == null) throw new BusinessException(NOT_FOUND);
        return new Feedback(row.id(), row.submittedAt(), row.category(), row.content(), row.status(),
                row.adminReply(), images(row));
    }

    private AdminFeedback admin(FeedbackEntity row, Optional<IdentityUserView> user) {
        return new AdminFeedback(row.id(), row.submittedAt(), row.category(), row.content(), row.status(),
                row.adminReply(), images(row), row.versionNo(), user.map(IdentityUserView::displayName).orElse(""),
                user.map(IdentityUserView::loginName).orElse(""), user.map(IdentityUserView::roleLabels).orElse(List.of()),
                user.map(IdentityUserView::organizationScopeLabel).orElse(""), row.pagePath(), row.userAgent());
    }

    private List<Image> images(FeedbackEntity row) {
        return documents.listAvailable(bound(row)).stream().map(FeedbackService::image).toList();
    }

    private static Image image(DocumentSummary document) {
        return new Image(document.id(), document.originalName());
    }

    private static <T> Results<T> results(Page<FeedbackEntity> page, Function<FeedbackEntity, T> mapper) {
        return new Results<>(page.getContent().stream().map(mapper).toList(), page.getNumber(),
                page.getSize(), page.getTotalElements(), page.getTotalPages());
    }
}
