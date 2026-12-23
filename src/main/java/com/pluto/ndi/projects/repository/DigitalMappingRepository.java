package com.pluto.ndi.projects.repository;

import com.pluto.ndi.projects.entity.DigitalMappingEntity;
import jakarta.persistence.LockModeType;
import java.util.*;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.*;

public interface DigitalMappingRepository extends JpaRepository<DigitalMappingEntity,UUID> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select m from DigitalMappingEntity m where m.id=:id")
    Optional<DigitalMappingEntity> findLockedById(UUID id);

    @Query("""
            select m from DigitalMappingEntity m
            where (:word is null or locate(:word,m.productName)>0)
              and (:enabled is null or m.enabled=:enabled)
              and (:platform is null or m.targetPlatform=:platform)
            order by m.updatedAt desc,m.id
            """)
    Page<DigitalMappingEntity> search(String word, Boolean enabled, String platform, Pageable pageable);
}
