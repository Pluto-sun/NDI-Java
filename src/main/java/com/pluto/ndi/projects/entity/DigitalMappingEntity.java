package com.pluto.ndi.projects.entity;

import com.pluto.ndi.projects.dto.Allocation.*;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name="digital_product_mapping")
@org.hibernate.annotations.SQLRestriction("deleted_at IS NULL")
public class DigitalMappingEntity {
    @Id private UUID id;
    @Version @Column(name="version_no") private Long version;
    @Column(length=200,nullable=false) private String productName;
    @Column(length=32,nullable=false) private String targetPlatform;
    private boolean enabled;
    @Column(length=500) private String remark;
    private UUID createdBy;
    private Instant createdAt;
    private UUID updatedBy;
    private Instant updatedAt;
    private Instant deletedAt;

    protected DigitalMappingEntity() {}

    public DigitalMappingEntity(UUID actor, Instant now, MappingWrite input) {
        id = UUID.randomUUID();
        createdBy = actor;
        createdAt = now;
        edit(actor,now,input);
    }

    public void edit(UUID actor, Instant now, MappingWrite input) {
        productName = input.productName();
        targetPlatform = input.targetPlatform();
        remark = input.remark();
        toggle(actor,now,input.enabled());
    }

    public void toggle(UUID actor, Instant now, boolean value) {
        enabled = value;
        updatedBy = actor;
        updatedAt = now;
    }

    public void delete(UUID actor, Instant now) {
        deletedAt = now;
        updatedBy = actor;
        updatedAt = now;
    }

    public UUID id() { return id; }
    public UUID updatedBy() { return updatedBy; }
    public Long version() { return version; }
    public Mapping response(String name) {
        return new Mapping(id,version,productName,targetPlatform,enabled,remark,name,updatedAt);
    }
}
