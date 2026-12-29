package com.pluto.ndi.documents.service;

import java.util.UUID;
import java.util.List;

/** 业务模块使用的文档上传、校验与下载能力。 */
public interface DocumentDirectory {

    UploadIntent beginUpload(String scopeType, UUID scopeId, UUID actorId, UploadCommand command);

    UUID storeImage(String scopeType, UUID scopeId, UUID actorId, String mediaType, byte[] content);

    DocumentSummary completeUpload(String scopeType, UUID scopeId, UUID actorId, UUID documentId);

    boolean isUsable(String scopeType, UUID scopeId, UUID documentId, String purposeCode);

    DownloadIntent download(String scopeType, UUID scopeId, UUID documentId);

    /** 业务服务完成授权后，可指定下载响应文件名。 */
    DownloadIntent downloadNamed(String scopeType, UUID scopeId, UUID documentId, String fileName);

    List<DocumentSummary> listAvailable(String scopeType, UUID scopeId);

    void delete(String scopeType, UUID scopeId, UUID documentId);

    /** 业务记录删除时同时废弃可用及尚未完成的附件。 */
    void deleteScope(String scopeType, UUID scopeId);

    UploadIntent beginUpload(ControlledScope scope, UploadCommand command, int limit);
    DocumentSummary completeUpload(ControlledScope scope, UUID documentId);
    void delete(ControlledScope scope, UUID documentId);
    void deleteScope(ControlledScope scope);
    void requireComplete(ControlledScope scope, int limit);
    List<DocumentSummary> listAvailable(ControlledScope scope);
    DownloadIntent download(ControlledScope scope, UUID documentId);
}
