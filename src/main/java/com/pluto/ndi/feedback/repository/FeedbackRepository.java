package com.pluto.ndi.feedback.repository;

import com.pluto.ndi.feedback.entity.FeedbackEntity;
import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.*;

public interface FeedbackRepository extends JpaRepository<FeedbackEntity, UUID> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select f from FeedbackEntity f where f.id=:id and f.createdBy=:actor and f.deletedAt is null")
    Optional<FeedbackEntity> lockMine(UUID id, UUID actor);

    Optional<FeedbackEntity> findByIdAndCreatedByAndDeletedAtIsNullAndSubmittedAtIsNotNull(UUID id, UUID actor);
    Optional<FeedbackEntity> findByIdAndDeletedAtIsNullAndSubmittedAtIsNotNull(UUID id);

    Page<FeedbackEntity> findByCreatedByAndDeletedAtIsNullAndSubmittedAtIsNotNullOrderBySubmittedAtDescIdDesc(
            UUID actor, Pageable pageable);

    @Query(value = """
            select f.*
            from system_feedback f
            left join identity_user_account u on u.id=f.created_by
            where f.deleted_at is null and f.submitted_at is not null
              and (:keyword is null or locate(:keyword,f.content)>0
                   or locate(:keyword,u.display_name)>0 or locate(:keyword,u.login_name)>0)
              and (:category is null or f.category=:category)
              and (:state is null or (:state='PENDING' and f.status is null) or f.status=:state)
              and (:since is null or f.submitted_at>=:since)
              and (:until is null or f.submitted_at<:until)
            order by f.submitted_at desc, f.id desc
            """, countQuery = """
            select count(*)
            from system_feedback f
            left join identity_user_account u on u.id=f.created_by
            where f.deleted_at is null and f.submitted_at is not null
              and (:keyword is null or locate(:keyword,f.content)>0
                   or locate(:keyword,u.display_name)>0 or locate(:keyword,u.login_name)>0)
              and (:category is null or f.category=:category)
              and (:state is null or (:state='PENDING' and f.status is null) or f.status=:state)
              and (:since is null or f.submitted_at>=:since)
              and (:until is null or f.submitted_at<:until)
            """, nativeQuery = true)
    Page<FeedbackEntity> search(String keyword, String category, String state, Instant since, Instant until,
                                Pageable pageable);

    @Modifying(clearAutomatically = true)
    @Query("""
            update FeedbackEntity f set f.status=:state,
              f.adminReply=case when :replaceReply=true then :reply else f.adminReply end,
              f.handledBy=:actor, f.handledAt=:now, f.updatedBy=:actor, f.updatedAt=:now,
              f.versionNo=f.versionNo+1
            where f.id=:id and f.deletedAt is null and f.submittedAt is not null and f.versionNo=:version
            """)
    int handle(UUID id, long version, UUID actor, Instant now, String state, boolean replaceReply, String reply);

    @Modifying(clearAutomatically = true)
    @Query("""
            update FeedbackEntity f set f.deletedAt=:now, f.updatedAt=:now, f.updatedBy=:actor,
              f.versionNo=f.versionNo+1
            where f.id=:id and f.deletedAt is null and f.submittedAt is not null and f.versionNo=:version
            """)
    int softDelete(UUID id, long version, UUID actor, Instant now);
}
