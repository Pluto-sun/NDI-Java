package com.pluto.ndi.integration;

import com.pluto.ndi.testsupport.ApplicationMySqlIT;

import com.pluto.ndi.NdiApplication;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.testcontainers.junit.jupiter.Testcontainers;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(classes = NdiApplication.class)
@Testcontainers(disabledWithoutDocker = true)
class ApplicationIT extends ApplicationMySqlIT {

    @Test
    void loadsApplicationContext() {
        assertThat(MYSQL.isRunning()).isTrue();
    }
}
