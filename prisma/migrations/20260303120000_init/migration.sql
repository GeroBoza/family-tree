-- CreateTable
CREATE TABLE `user` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `email` VARCHAR(255) NOT NULL,
    `emailVerified` BOOLEAN NOT NULL DEFAULT false,
    `image` VARCHAR(512) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `user_email_key`(`email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `session` (
    `id` VARCHAR(191) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `token` VARCHAR(255) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `ipAddress` VARCHAR(64) NULL,
    `userAgent` VARCHAR(512) NULL,
    `userId` VARCHAR(191) NOT NULL,

    UNIQUE INDEX `session_token_key`(`token`),
    INDEX `session_userId_idx`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `account` (
    `id` VARCHAR(191) NOT NULL,
    `accountId` VARCHAR(255) NOT NULL,
    `providerId` VARCHAR(64) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `accessToken` TEXT NULL,
    `refreshToken` TEXT NULL,
    `idToken` TEXT NULL,
    `accessTokenExpiresAt` DATETIME(3) NULL,
    `refreshTokenExpiresAt` DATETIME(3) NULL,
    `scope` VARCHAR(512) NULL,
    `password` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `account_userId_idx`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `verification` (
    `id` VARCHAR(191) NOT NULL,
    `identifier` VARCHAR(255) NOT NULL,
    `value` TEXT NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `verification_identifier_idx`(`identifier`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `auth_rate_limit` (
    `id` VARCHAR(191) NOT NULL,
    `key` VARCHAR(255) NOT NULL,
    `action` VARCHAR(64) NOT NULL,
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `windowStart` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `blockedUntil` DATETIME(3) NULL,

    INDEX `auth_rate_limit_windowStart_idx`(`windowStart`),
    UNIQUE INDEX `auth_rate_limit_key_action_key`(`key`, `action`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `family_tree` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(160) NOT NULL,
    `description` TEXT NULL,
    `contentVersion` INTEGER NOT NULL DEFAULT 1,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `tree_member` (
    `id` VARCHAR(191) NOT NULL,
    `treeId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `role` ENUM('OWNER', 'EDITOR', 'VIEWER') NOT NULL,
    `joinedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `tree_member_userId_idx`(`userId`),
    UNIQUE INDEX `tree_member_treeId_userId_key`(`treeId`, `userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `tree_invitation` (
    `id` VARCHAR(191) NOT NULL,
    `treeId` VARCHAR(191) NOT NULL,
    `tokenHash` VARCHAR(128) NOT NULL,
    `role` ENUM('EDITOR', 'VIEWER') NOT NULL DEFAULT 'EDITOR',
    `expiresAt` DATETIME(3) NOT NULL,
    `revokedAt` DATETIME(3) NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `tree_invitation_tokenHash_key`(`tokenHash`),
    INDEX `tree_invitation_treeId_idx`(`treeId`),
    INDEX `tree_invitation_expiresAt_idx`(`expiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `person` (
    `id` VARCHAR(191) NOT NULL,
    `treeId` VARCHAR(191) NOT NULL,
    `firstName` VARCHAR(120) NOT NULL,
    `lastName` VARCHAR(120) NOT NULL,
    `biography` TEXT NULL,
    `vitalStatus` ENUM('LIVING', 'DECEASED', 'UNKNOWN') NOT NULL DEFAULT 'UNKNOWN',
    `birthPrecision` ENUM('DAY', 'MONTH', 'YEAR', 'UNKNOWN') NOT NULL DEFAULT 'UNKNOWN',
    `birthCertainty` ENUM('EXACT', 'APPROXIMATE', 'UNKNOWN') NOT NULL DEFAULT 'UNKNOWN',
    `birthYear` INTEGER NULL,
    `birthMonth` INTEGER NULL,
    `birthDay` INTEGER NULL,
    `deathPrecision` ENUM('DAY', 'MONTH', 'YEAR', 'UNKNOWN') NULL,
    `deathCertainty` ENUM('EXACT', 'APPROXIMATE', 'UNKNOWN') NULL,
    `deathYear` INTEGER NULL,
    `deathMonth` INTEGER NULL,
    `deathDay` INTEGER NULL,
    `photoObjectKey` VARCHAR(512) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `person_treeId_lastName_firstName_idx`(`treeId`, `lastName`, `firstName`),
    UNIQUE INDEX `person_id_treeId_key`(`id`, `treeId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `parent_child` (
    `id` VARCHAR(191) NOT NULL,
    `treeId` VARCHAR(191) NOT NULL,
    `parentId` VARCHAR(191) NOT NULL,
    `childId` VARCHAR(191) NOT NULL,
    `role` ENUM('FATHER', 'MOTHER') NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `parent_child_treeId_childId_role_idx`(`treeId`, `childId`, `role`),
    INDEX `parent_child_treeId_parentId_idx`(`treeId`, `parentId`),
    UNIQUE INDEX `parent_child_treeId_parentId_childId_key`(`treeId`, `parentId`, `childId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `partnership` (
    `id` VARCHAR(191) NOT NULL,
    `treeId` VARCHAR(191) NOT NULL,
    `personAId` VARCHAR(191) NOT NULL,
    `personBId` VARCHAR(191) NOT NULL,
    `type` ENUM('PARTNERSHIP', 'MARRIAGE') NOT NULL DEFAULT 'PARTNERSHIP',
    `status` ENUM('CURRENT', 'SEPARATED', 'DIVORCED', 'ENDED_BY_DEATH') NOT NULL DEFAULT 'CURRENT',
    `startYear` INTEGER NULL,
    `startMonth` INTEGER NULL,
    `startDay` INTEGER NULL,
    `endYear` INTEGER NULL,
    `endMonth` INTEGER NULL,
    `endDay` INTEGER NULL,
    `notes` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `partnership_treeId_personAId_idx`(`treeId`, `personAId`),
    INDEX `partnership_treeId_personBId_idx`(`treeId`, `personBId`),
    UNIQUE INDEX `partnership_treeId_personAId_personBId_key`(`treeId`, `personAId`, `personBId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `upload` (
    `id` VARCHAR(191) NOT NULL,
    `treeId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `objectKey` VARCHAR(512) NOT NULL,
    `contentType` VARCHAR(128) NOT NULL,
    `byteSize` INTEGER NOT NULL,
    `status` ENUM('PENDING', 'CONFIRMED', 'EXPIRED', 'DELETED') NOT NULL DEFAULT 'PENDING',
    `expiresAt` DATETIME(3) NOT NULL,
    `confirmedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `upload_objectKey_key`(`objectKey`),
    INDEX `upload_treeId_status_idx`(`treeId`, `status`),
    INDEX `upload_expiresAt_status_idx`(`expiresAt`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `session` ADD CONSTRAINT `session_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `account` ADD CONSTRAINT `account_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `tree_member` ADD CONSTRAINT `tree_member_treeId_fkey` FOREIGN KEY (`treeId`) REFERENCES `family_tree`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `tree_member` ADD CONSTRAINT `tree_member_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `tree_invitation` ADD CONSTRAINT `tree_invitation_treeId_fkey` FOREIGN KEY (`treeId`) REFERENCES `family_tree`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `tree_invitation` ADD CONSTRAINT `tree_invitation_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `person` ADD CONSTRAINT `person_treeId_fkey` FOREIGN KEY (`treeId`) REFERENCES `family_tree`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `parent_child` ADD CONSTRAINT `parent_child_treeId_fkey` FOREIGN KEY (`treeId`) REFERENCES `family_tree`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `parent_child` ADD CONSTRAINT `parent_child_parentId_treeId_fkey` FOREIGN KEY (`parentId`, `treeId`) REFERENCES `person`(`id`, `treeId`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `parent_child` ADD CONSTRAINT `parent_child_childId_treeId_fkey` FOREIGN KEY (`childId`, `treeId`) REFERENCES `person`(`id`, `treeId`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `partnership` ADD CONSTRAINT `partnership_treeId_fkey` FOREIGN KEY (`treeId`) REFERENCES `family_tree`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `partnership` ADD CONSTRAINT `partnership_personAId_treeId_fkey` FOREIGN KEY (`personAId`, `treeId`) REFERENCES `person`(`id`, `treeId`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `partnership` ADD CONSTRAINT `partnership_personBId_treeId_fkey` FOREIGN KEY (`personBId`, `treeId`) REFERENCES `person`(`id`, `treeId`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `upload` ADD CONSTRAINT `upload_treeId_fkey` FOREIGN KEY (`treeId`) REFERENCES `family_tree`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `upload` ADD CONSTRAINT `upload_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

