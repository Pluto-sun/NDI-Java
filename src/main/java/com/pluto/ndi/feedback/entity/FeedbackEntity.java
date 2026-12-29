package com.pluto.ndi.feedback.entity;

import com.pluto.ndi.shared.web.SafeText;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "system_feedback")
public class FeedbackEntity {
    @Id private UUID id;
    @Column(length = 16) private String category;
    @Column(length = 2000) private String content;
    private String pagePath;
    @Column(length = 512) private String userAgent;
    private Instant submittedAt;
    @Column(length = 16) private String status;
    @Column(length = 1000) private String adminReply;
    private UUID handledBy;
    private Instant handledAt;
    @Column(nullable = false) private UUID createdBy;
    @Column(nullable = false) private Instant createdAt;
    @Column(nullable = false) private UUID updatedBy;
    @Column(nullable = false) private Instant updatedAt;
    private Instant deletedAt;
    @Column(insertable = false, updatable = false) private Byte activeKey;
    @Version private Long versionNo;

    protected FeedbackEntity() {}

    public FeedbackEntity(UUID actor, Instant now) {
        id = UUID.randomUUID();
        createdBy = updatedBy = actor;
        createdAt = updatedAt = now;
    }

    public void submit(String category, String content, String path, String agent, Instant now) {
        this.category = category;
        this.content = content;
        pagePath = SafeText.truncate(path, 255);
        userAgent = SafeText.truncate(agent, 512);
        submittedAt = updatedAt = now;
    }

    public UUID id() { return id; }
    public UUID createdBy() { return createdBy; }
    public Instant submittedAt() { return submittedAt; }
    public String category() { return category; }
    public String content() { return content; }
    public String pagePath() { return pagePath; }
    public String userAgent() { return userAgent; }
    public String status() { return status; }
    public String adminReply() { return adminReply; }
    public Long versionNo() { return versionNo; }
}
