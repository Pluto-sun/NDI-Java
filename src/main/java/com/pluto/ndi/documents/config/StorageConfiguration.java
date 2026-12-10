package com.pluto.ndi.documents.config;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Configuration;

@Configuration
@EnableConfigurationProperties({StorageProperties.class, BrowserStorageProperties.class})
public class StorageConfiguration {
}
