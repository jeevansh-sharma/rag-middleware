
CREATE DATABASE IF NOT EXISTS rag_platform
CHARACTER SET utf8mb4
COLLATE utf8mb4_unicode_ci;

USE rag_platform;


-- 1. USERS TABLE

CREATE TABLE users (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,

    name VARCHAR(100) NOT NULL,

    email VARCHAR(255) NOT NULL UNIQUE,

    password_hash VARCHAR(255) NOT NULL,

    status ENUM('active', 'disabled')
        NOT NULL DEFAULT 'active',

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;


-- 2. REFRESH TOKENS TABLE

CREATE TABLE refresh_tokens (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,

    user_id BIGINT UNSIGNED NOT NULL,

    token_hash CHAR(64) NOT NULL UNIQUE,

    expires_at DATETIME NOT NULL,

    revoked_at DATETIME DEFAULT NULL,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_refresh_user
        FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE,

    INDEX idx_refresh_user (user_id),
    INDEX idx_refresh_expiry (expires_at)
) ENGINE=InnoDB;


-- 3. USAGE LOGS TABLE

CREATE TABLE usage_logs (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,

    user_id BIGINT UNSIGNED NOT NULL,

    request_id CHAR(36) NOT NULL UNIQUE,

    conversation_id CHAR(36) DEFAULT NULL,

    model VARCHAR(100) NOT NULL,

    prompt_tokens INT UNSIGNED NOT NULL DEFAULT 0,

    completion_tokens INT UNSIGNED NOT NULL DEFAULT 0,

    total_tokens INT UNSIGNED NOT NULL DEFAULT 0,

    cost DECIMAL(14, 8) NOT NULL DEFAULT 0,

    latency_ms INT UNSIGNED DEFAULT NULL,

    status ENUM('success', 'failed') NOT NULL,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_usage_user
        FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE,

    INDEX idx_usage_user (user_id),
    INDEX idx_usage_created (created_at),
    INDEX idx_usage_model (model),
    INDEX idx_usage_conversation (conversation_id)
) ENGINE=InnoDB;


-- 4. USER USAGE TABLE

CREATE TABLE user_usage (
    user_id BIGINT UNSIGNED PRIMARY KEY,

    total_api_calls BIGINT UNSIGNED NOT NULL DEFAULT 0,

    total_prompt_tokens BIGINT UNSIGNED NOT NULL DEFAULT 0,

    total_completion_tokens BIGINT UNSIGNED NOT NULL DEFAULT 0,

    total_tokens BIGINT UNSIGNED NOT NULL DEFAULT 0,

    total_cost DECIMAL(14, 8) NOT NULL DEFAULT 0,

    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT fk_user_usage
        FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE documents (
    id CHAR(36) PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,

    original_name VARCHAR(255) NOT NULL,
    stored_name VARCHAR(255) NOT NULL,
    file_path VARCHAR(500) NOT NULL,

    mime_type VARCHAR(100) NOT NULL,
    file_size BIGINT UNSIGNED NOT NULL,

    status ENUM(
        'uploaded',
        'processing',
        'completed',
        'failed'
    ) NOT NULL DEFAULT 'uploaded',

    error_message TEXT NULL,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    INDEX idx_documents_user_id (user_id),
    INDEX idx_documents_status (status),

    CONSTRAINT fk_documents_user
        FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE
);


CREATE TABLE collections (
    id CHAR(36) PRIMARY KEY,

    user_id BIGINT UNSIGNED NOT NULL,

    name VARCHAR(255) NOT NULL,
    description TEXT NULL,

    processing_mode ENUM('batch', 'microbatch')
        NOT NULL DEFAULT 'microbatch',

    status ENUM(
        'created',
        'uploaded',
        'queued',
        'processing',
        'completed',
        'partially_completed'
        'failed'
    ) NOT NULL DEFAULT 'created',

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    UNIQUE KEY uq_collections_id_user_id (id, user_id),

    INDEX idx_collections_user_id (user_id),
    INDEX idx_collections_status (status),

    CONSTRAINT fk_collections_user
        FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE

) ENGINE=InnoDB;



ALTER TABLE documents
ADD COLUMN collection_id CHAR(36) NULL,
ADD INDEX idx_documents_collection_id (collection_id),
ADD CONSTRAINT fk_documents_collection_user
    FOREIGN KEY (collection_id, user_id)
    REFERENCES collections(id, user_id)
    ON DELETE RESTRICT;

ALTER TABLE documents
ADD COLUMN checksum VARCHAR(64) NULL,
ADD COLUMN chunk_count INT DEFAULT 0,
ADD COLUMN ingested_at DATETIME NULL;

ALTER TABLE documents
ADD COLUMN ingestion_error TEXT NULL;

ALTER TABLE documents
ADD COLUMN current_stage VARCHAR(30) NULL;

ALTER TABLE documents
ADD COLUMN ingestion_stages JSON NULL;


CREATE TABLE ingestion_jobs (
    id VARCHAR(36) PRIMARY KEY,
    user_id VARCHAR(36) NOT NULL,
    collection_id VARCHAR(36) NOT NULL,

    status ENUM(
        'queued',
        'processing',
        'completed',
        'partially_completed',
        'failed',
        'cancelled'
    ) NOT NULL DEFAULT 'queued',

    total_documents INT NOT NULL DEFAULT 0,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    started_at TIMESTAMP NULL,
    completed_at TIMESTAMP NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    INDEX idx_jobs_user (user_id),
    INDEX idx_jobs_collection (collection_id)
);

CREATE TABLE ingestion_job_documents (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,

    job_id VARCHAR(36) NOT NULL,
    document_id VARCHAR(36) NOT NULL,

    status ENUM(
        'pending',
        'processing',
        'completed',
        'failed',
        'skipped'
    ) NOT NULL DEFAULT 'pending',

    current_stage VARCHAR(30) NULL,

    ingestion_stages JSON NULL,

    checksum CHAR(64) NULL,
    chunk_count INT NULL,

    error TEXT NULL,

    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    started_at TIMESTAMP NULL,
    completed_at TIMESTAMP NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ON UPDATE CURRENT_TIMESTAMP,

    UNIQUE KEY unique_job_document (job_id, document_id),

    INDEX idx_job_documents_job (job_id),
    INDEX idx_job_documents_document (document_id),

    CONSTRAINT fk_job_documents_job
        FOREIGN KEY (job_id)
        REFERENCES ingestion_jobs(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_job_documents_document
        FOREIGN KEY (document_id)
        REFERENCES documents(id)
        ON DELETE CASCADE
);

ALTER TABLE ingestion_job_documents
ADD COLUMN original_name VARCHAR(255) NULL
AFTER document_id;

ALTER TABLE ingestion_job_documents
ADD COLUMN skipped BOOLEAN NOT NULL DEFAULT FALSE;