/**
 * Unified File Service
 *
 * Single entry point for ALL file operations across the application.
 * Replaces duplicated upload/download/delete/encrypt logic in 7 modules.
 *
 * Responsibilities:
 * - Upload: Accept multer file, move to structured storage, optional encryption
 * - Download: Stream file, auto-decrypt if encrypted
 * - Delete: Remove physical file + optional GED/source cleanup
 * - Sync to GED: Create/update/remove document entries in GED
 * - File info: Centralized MIME type detection, checksum, stats
 *
 * Usage:
 *   import { unifiedFileService } from '@/shared/services/unified-file.service';
 *   const result = await unifiedFileService.upload(file, { encrypt: true, module: 'staff-documents' });
 *   const stream = await unifiedFileService.download(result.filePath, { decrypt: true });
 *   await unifiedFileService.syncToGED({ ... });
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { Response } from 'express';
import { ObjectId } from 'mongodb';
import { getDb } from '../../config/mongo';
import { encryptFile, decryptFile, calculateFileChecksum, getFileInfo } from './file-encryption.service';
import { DocumentRepository } from '../../modules/documents/repositories/document.repository';
import { FolderRepository } from '../../modules/documents/repositories/folder.repository';
import {
  DocumentCategory,
  DocumentSource,
  DocumentSourceStatus,
} from '../../modules/documents/models/document.model';

// ─── Constants ────────────────────────────────────────────────

const UPLOADS_ROOT = path.join(__dirname, '../../../uploads');

/** Module-specific storage subdirectories */
const MODULE_DIRS: Record<string, string> = {
  'staff-documents': 'staff',
  'inscriptions': 'inscriptions',   // Fixed: was '' but should match actual path
  'documents': 'documents',
  'photos': 'photos',
  'recruitment': 'recruitment',
  'child-documents': 'documents',
  'child-contracts': 'child-contracts',  // Fixed: was '' but should have own dir
};

// ─── Types ────────────────────────────────────────────────────

export interface UploadOptions {
  /** Which module is uploading (determines storage path) */
  module: 'staff-documents' | 'inscriptions' | 'documents' | 'photos' | 'recruitment' | 'child-documents' | 'child-contracts';
  /** Encrypt file after saving (AES-256-GCM) */
  encrypt?: boolean;
  /** Custom subdirectory (e.g., userId for staff, inscriptionId for inscriptions) */
  subDir?: string;
  /** Generate thumbnail (photos only) */
  generateThumbnail?: boolean;
}

export interface UploadResult {
  /** Stored filename */
  filename: string;
  /** Relative path from uploads root */
  filePath: string;
  /** Absolute path on disk */
  absolutePath: string;
  /** File size in bytes */
  fileSize: number;
  /** MIME type */
  mimeType: string;
  /** File extension without dot */
  extension: string;
  /** SHA-256 checksum */
  checksum: string;
  /** Whether file was encrypted */
  isEncrypted: boolean;
  /** URL for API access */
  fileUrl: string;
  /** Thumbnail relative path (photos only) */
  thumbnailPath?: string;
}

export interface DownloadOptions {
  /** Auto-decrypt if encrypted */
  decrypt?: boolean;
  /** Serve inline instead of attachment */
  inline?: boolean;
  /** Custom filename for download */
  filename?: string;
}

export interface GEDSyncInput {
  /** Source module */
  source: DocumentSource;
  /** Display name in GED */
  displayName: string;
  /** Original filename */
  originalName: string;
  /** File metadata */
  file: {
    filename: string;
    filePath: string;
    mimeType: string;
    fileSize: number;
    extension: string;
    checksum: string;
  };
  /** Target folder resolution */
  folder: {
    /** Root folder slug (e.g., 'staff', 'inscriptions', 'documents-reglementaires') */
    rootSlug: string;
    /** Root folder display name */
    rootName: string;
    /** Sub-folder path segments (e.g., ['Famille Lamoly', 'Elya']) */
    subFolders: string[];
    /** Folder color */
    color?: string;
    /** Icon */
    icon?: string;
    /** Allowed roles */
    allowedRoles?: string[];
    /** Staff user ID for tagging staff folders (for auto-assign) */
    staffUserId?: string;
  };
  /** Document category */
  category: DocumentCategory;
  /** Entity relationship */
  relatedEntityType?: 'child' | 'family' | 'staff' | 'creche';
  /** Tags array */
  tags: string[];
  /** Description */
  description?: string;
  /** Source-specific IDs for reverse sync */
  sourceIds?: {
    inscriptionId?: string;
    staffId?: string;
    staffDocumentId?: string;
    childDocumentId?: string;
    invoiceId?: string;
    invoiceNumber?: string;
    photoId?: string;
    albumId?: string;
  };
  /** Source document type (e.g., 'carte_identite', 'contrat_travail') */
  sourceDocType?: string;
  /** Source status */
  sourceStatus?: DocumentSourceStatus;
  /** URL for downloading via source API (for encrypted docs) */
  sourceFileUrl?: string;
  /** Whether file is encrypted on disk */
  isEncrypted?: boolean;
  /** Who uploaded */
  uploadedBy: string;
  /** Requires signature flag */
  requiresSignature?: boolean;
}

// ─── Service ──────────────────────────────────────────────────

class UnifiedFileService {
  private documentRepo: DocumentRepository;
  private folderRepo: FolderRepository;

  constructor() {
    this.documentRepo = new DocumentRepository();
    this.folderRepo = new FolderRepository();
  }

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // UPLOAD
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  /**
   * Upload a file: move from multer temp → structured storage, optional encryption.
   */
  async upload(file: Express.Multer.File, options: UploadOptions): Promise<UploadResult> {
    const { module, encrypt: shouldEncrypt = false, subDir } = options;

    // Determine target directory
    const moduleDir = MODULE_DIRS[module] || module;
    const targetSubDir = subDir ? path.join(moduleDir, subDir) : moduleDir;

    // For documents module: use year/month structure
    let finalDir: string;
    if (module === 'documents' || module === 'child-documents') {
      const now = new Date();
      const yearMonth = `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}`;
      finalDir = path.join(UPLOADS_ROOT, 'documents', yearMonth);
    } else {
      finalDir = path.join(UPLOADS_ROOT, targetSubDir);
    }

    // Ensure directory exists
    if (!fs.existsSync(finalDir)) {
      fs.mkdirSync(finalDir, { recursive: true });
    }

    // Generate unique filename
    const ext = path.extname(file.originalname);
    const baseName = path.basename(file.originalname, ext);
    const uniqueSuffix = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    const storedFilename = `${baseName}-${uniqueSuffix}${ext}`;
    const absolutePath = path.join(finalDir, storedFilename);

    // Move file from multer temp location
    await fs.promises.copyFile(file.path, absolutePath);
    await fs.promises.unlink(file.path);

    // Encrypt if requested
    let isEncrypted = false;
    if (shouldEncrypt) {
      isEncrypted = encryptFile(absolutePath);
    }

    // Calculate checksum (after encryption, so it matches what's on disk)
    const checksum = calculateFileChecksum(absolutePath);

    // Build relative path from uploads root
    const filePath = path.relative(UPLOADS_ROOT, absolutePath).replace(/\\/g, '/');

    // Generate thumbnail for photos
    let thumbnailPath: string | undefined;
    if (options.generateThumbnail && file.mimetype.startsWith('image/')) {
      thumbnailPath = await this.generateThumbnail(absolutePath, storedFilename);
    }

    const extension = ext.slice(1).toLowerCase();

    return {
      filename: storedFilename,
      filePath,
      absolutePath,
      fileSize: file.size,
      mimeType: file.mimetype,
      extension,
      checksum,
      isEncrypted,
      fileUrl: `/api/uploads/${filePath}`,
      thumbnailPath,
    };
  }

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // DOWNLOAD
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  /**
   * Stream a file download to response, with optional auto-decryption.
   */
  async download(res: Response, relativePath: string, options: DownloadOptions = {}): Promise<void> {
    const { decrypt: shouldDecrypt = false, inline = false, filename } = options;

    const absolutePath = this.resolveAbsolutePath(relativePath);

    // Security: prevent path traversal
    const normalizedPath = path.normalize(absolutePath);
    const normalizedRoot = path.normalize(UPLOADS_ROOT);
    if (!normalizedPath.startsWith(normalizedRoot)) {
      throw new Error('Invalid file path — path traversal attempt');
    }

    if (!fs.existsSync(normalizedPath)) {
      throw new Error('File not found on disk');
    }

    const info = getFileInfo(normalizedPath);
    const downloadName = filename || info.filename;
    const disposition = inline ? 'inline' : 'attachment';
    const sanitizedName = downloadName.replace(/[^\w\s.-]/g, '_');

    res.setHeader('Content-Type', info.mimeType);
    res.setHeader('Content-Disposition', `${disposition}; filename="${sanitizedName}"`);

    if (shouldDecrypt) {
      // Decrypt in-memory and send buffer
      const buffer = decryptFile(normalizedPath);
      if (buffer) {
        res.setHeader('Content-Length', buffer.length);
        res.end(buffer);
        return;
      }
    }

    // Stream raw file
    const stats = fs.statSync(normalizedPath);
    res.setHeader('Content-Length', stats.size);

    const stream = fs.createReadStream(normalizedPath);
    stream.on('error', (error) => {
      console.error('[unified-file] Stream error:', error);
      if (!res.headersSent) {
        res.status(500).json({ success: false, error: { code: 'DOWNLOAD_ERROR', message: 'Failed to stream file' } });
      }
    });
    stream.pipe(res);
  }

  /**
   * Decrypt a file and return its buffer (for programmatic use).
   */
  decryptFileBuffer(relativePath: string): Buffer | null {
    const absolutePath = this.resolveAbsolutePath(relativePath);
    return decryptFile(absolutePath);
  }

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // DELETE
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  /**
   * Delete a physical file from disk.
   */
  async deleteFile(relativePath: string): Promise<boolean> {
    try {
      const absolutePath = this.resolveAbsolutePath(relativePath);
      if (fs.existsSync(absolutePath)) {
        await fs.promises.unlink(absolutePath);
        return true;
      }
      return false;
    } catch (err) {
      console.error('[unified-file] Delete error:', err);
      return false;
    }
  }

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // GED SYNC (Unified)
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  /**
   * Sync a document to the GED (Documents module).
   * Replaces 5 separate sync methods in DocumentSyncService:
   * - syncInscriptionDocument → syncToGED({ source: INSCRIPTION, ... })
   * - syncStaffDocument      → syncToGED({ source: STAFF, ... })
   * - syncChildDocument      → syncToGED({ source: CHILD_DOCUMENT, ... })
   * - syncContractDocument   → syncToGED({ source: CONTRACT, ... })
   *
   * The method handles:
   * 1. Check for existing synced doc (skip if already synced)
   * 2. Resolve/create folder hierarchy
   * 3. Create document entry in GED
   */
  async syncToGED(input: GEDSyncInput): Promise<ObjectId | null> {
    try {
      // 1. Check if already synced (avoid duplicates)
      const existing = await this.findExistingSyncedDoc(input);
      if (existing) {
        // Update status only
        if (input.sourceStatus) {
          await this.documentRepo.updateSourceStatus(existing._id, input.sourceStatus);
        }
        console.log(`📄 Updated synced document status: ${input.sourceDocType} → ${input.sourceStatus}`);
        return existing._id;
      }

      // 2. Resolve folder hierarchy
      const folderId = await this.resolveFolder(input.folder, input.uploadedBy);
      if (!folderId) {
        console.warn(`⚠️ No folder resolved for: ${input.folder.rootSlug}, skipping sync`);
        return null;
      }

      // 3. Create document entry in GED
      const doc = await this.documentRepo.createDocument({
        filename: input.file.filename,
        originalName: input.originalName,
        displayName: input.displayName,
        mimeType: input.file.mimeType,
        fileSize: input.file.fileSize,
        filePath: input.file.filePath,
        fileExtension: input.file.extension,
        folderId,
        category: input.category,
        tags: input.tags,
        description: input.description,
        relatedEntityType: input.relatedEntityType,
        checksum: input.file.checksum,
        uploadedBy: input.uploadedBy,
        requiresSignature: input.requiresSignature,
        source: input.source,
        sourceStatus: input.sourceStatus,
        sourceDocType: input.sourceDocType,
        sourceInscriptionId: input.sourceIds?.inscriptionId,
        sourceStaffId: input.sourceIds?.staffId,
        sourceStaffDocumentId: input.sourceIds?.staffDocumentId,
        sourceChildDocumentId: input.sourceIds?.childDocumentId,
        sourceInvoiceId: input.sourceIds?.invoiceId,
        sourceInvoiceNumber: input.sourceIds?.invoiceNumber,
        sourcePhotoId: input.sourceIds?.photoId,
        sourceAlbumId: input.sourceIds?.albumId,
        sourceFileUrl: input.sourceFileUrl,
        isEncrypted: input.isEncrypted,
      });

      console.log(`✅ Synced to GED: ${input.displayName}`);
      return doc._id;
    } catch (error: any) {
      console.error(`❌ GED sync failed for ${input.displayName}:`, error.message);
      return null;
    }
  }

  /**
   * Remove a synced document from the GED.
   * Replaces removeSyncedDocument, removeSyncedStaffDocument, removeSyncedChildDocument.
   */
  async removeSyncFromGED(
    source: DocumentSource,
    sourceIds: { inscriptionId?: string; staffId?: string; staffDocumentId?: string; docType?: string; childDocumentId?: string; photoId?: string },
    userId: string
  ): Promise<boolean> {
    try {
      let existing: any = null;

      switch (source) {
        case DocumentSource.INSCRIPTION:
          if (sourceIds.inscriptionId && sourceIds.docType) {
            existing = await this.documentRepo.findBySourceInscription(
              sourceIds.inscriptionId, sourceIds.docType
            );
          }
          break;
        case DocumentSource.STAFF:
          // Use staffDocumentId for unique lookup (preferred)
          if (sourceIds.staffDocumentId) {
            existing = await this.documentRepo.findBySourceStaffDocumentId(
              sourceIds.staffDocumentId
            );
          } else if (sourceIds.staffId && sourceIds.docType) {
            // Fallback to staffId + docType (for backward compat)
            existing = await this.documentRepo.findBySourceStaffDocument(
              sourceIds.staffId, sourceIds.docType
            );
          }
          break;
        case DocumentSource.CHILD_DOCUMENT:
          if (sourceIds.childDocumentId) {
            existing = await this.documentRepo.findBySourceChildDocument(
              sourceIds.childDocumentId
            );
          }
          break;
        case DocumentSource.PHOTO:
          if (sourceIds.photoId) {
            existing = await this.documentRepo.findBySourcePhoto(
              sourceIds.photoId
            );
          }
          break;
      }

      if (existing) {
        await this.documentRepo.softDeleteDocument(existing._id, userId);
        await this.folderRepo.decrementDocumentCount(existing.folderId, existing.fileSize);
        console.log(`🗑️ Removed synced GED document (${source}): ${sourceIds.staffDocumentId || sourceIds.docType || sourceIds.childDocumentId || sourceIds.photoId}`);
        return true;
      }

      return false;
    } catch (error: any) {
      console.error(`❌ GED sync removal failed:`, error.message);
      return false;
    }
  }

  /**
   * Remove ALL synced documents for an inscription from GED.
   */
  async removeAllSyncFromGED(inscriptionId: string, userId: string): Promise<number> {
    try {
      const docs = await this.documentRepo.findByInscriptionId(inscriptionId);
      if (docs.length === 0) return 0;

      const count = await this.documentRepo.softDeleteByInscription(inscriptionId, userId);

      // Update folder stats
      const folderUpdates = new Map<string, number>();
      for (const doc of docs) {
        const key = doc.folderId.toString();
        folderUpdates.set(key, (folderUpdates.get(key) || 0) + doc.fileSize);
      }
      for (const [folderId, size] of folderUpdates) {
        await this.folderRepo.decrementDocumentCount(new ObjectId(folderId), size);
      }

      console.log(`🗑️ Removed ${count} synced documents for inscription ${inscriptionId}`);
      return count;
    } catch (error: any) {
      console.error(`❌ Bulk GED sync removal failed:`, error.message);
      return 0;
    }
  }

  /**
   * Update source status of a synced GED document.
   */
  async updateGEDSourceStatus(
    source: DocumentSource,
    sourceIds: { inscriptionId?: string; staffId?: string; docType?: string; childDocumentId?: string; childId?: string; fileUrl?: string },
    newStatus: DocumentSourceStatus
  ): Promise<boolean> {
    try {
      let existing: any = null;

      switch (source) {
        case DocumentSource.INSCRIPTION:
          // For untyped documents or when fileUrl is provided, search by fileUrl first
          if (sourceIds.fileUrl) {
            existing = await this.documentRepo.findBySourceFileUrl(sourceIds.fileUrl);
          }
          // Fallback to type-based search
          if (!existing && sourceIds.inscriptionId && sourceIds.docType) {
            existing = await this.documentRepo.findBySourceInscription(
              sourceIds.inscriptionId, sourceIds.docType, sourceIds.childId
            );
          }
          break;
        case DocumentSource.STAFF:
          if (sourceIds.staffId && sourceIds.docType) {
            existing = await this.documentRepo.findBySourceStaffDocument(
              sourceIds.staffId, sourceIds.docType
            );
          }
          break;
        case DocumentSource.CHILD_DOCUMENT:
          if (sourceIds.childDocumentId) {
            existing = await this.documentRepo.findBySourceChildDocument(
              sourceIds.childDocumentId
            );
          }
          break;
      }

      if (existing) {
        await this.documentRepo.updateSourceStatus(existing._id, newStatus);
        return true;
      }

      return false;
    } catch (error: any) {
      console.error(`❌ GED status update failed:`, error.message);
      return false;
    }
  }

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // SHARED HELPERS
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  /**
   * Resolve absolute path from various URL/path formats.
   */
  resolveAbsolutePath(filePathOrUrl: string): string {
    // Strip API prefixes
    const patterns = [
      /^\/api\/uploads\//,
      /^\/uploads\//,
      /^uploads\//,          // legacy: chemins stockés sans slash initial
      /^\/api\/inscriptions\/files\//,
      /^\/inscriptions\/files\//,
      /^\/api\/documents\/file\//,
    ];

    let relativePath = filePathOrUrl;
    for (const pattern of patterns) {
      if (pattern.test(filePathOrUrl)) {
        relativePath = filePathOrUrl.replace(pattern, '');
        break;
      }
    }

    return path.join(UPLOADS_ROOT, relativePath);
  }

  /**
   * Get the uploads root directory path.
   */
  getUploadsRoot(): string {
    return UPLOADS_ROOT;
  }

  /**
   * Check if a file exists on disk.
   */
  fileExists(relativePath: string): boolean {
    return fs.existsSync(this.resolveAbsolutePath(relativePath));
  }

  /**
   * Get file info from a relative path.
   */
  getFileInfo(relativePath: string) {
    return getFileInfo(this.resolveAbsolutePath(relativePath));
  }

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // STAFF FOLDER PRE-CREATION
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  /**
   * Create GED folder structure for a staff member at user registration.
   * Called automatically when non-parent users are created.
   * Creates: /Personnel/{StaffName (userId-short)}/
   * 
   * @param userId - User ID (e.g., "user_abc123...")
   * @param userName - Display name (e.g., "Martin Jean")
   * @param createdBy - Who initiated the creation (defaults to 'system')
   */
  async createStaffFolders(
    userId: string,
    userName: string,
    createdBy: string = 'system'
  ): Promise<{ success: boolean; folderPath: string | null }> {
    try {
      // Generate unique folder name (same logic as staff-documents.service.ts)
      const shortId = userId.replace(/^user_/, '').slice(-3).toLowerCase();
      const staffFolderName = `${userName.trim()} (${shortId})`;

      // Use resolveFolder to create /Personnel/{staffName}/
      const folderId = await this.resolveFolder(
        {
          rootSlug: 'staff',
          rootName: 'Personnel',
          subFolders: [staffFolderName],
          color: '#3D7CB8',
          icon: 'briefcase',
          staffUserId: userId,
        },
        createdBy
      );

      if (!folderId) {
        console.error(`[createStaffFolders] Failed to create folder for ${userName} (${userId})`);
        return { success: false, folderPath: null };
      }

      // Get the created folder path
      const db = getDb();
      const folder = await db.collection('folders').findOne({ _id: folderId });
      const folderPath = folder?.path || `/staff/${this.makeSlug(staffFolderName)}`;

      console.log(`📁 Pre-created staff folder: ${folderPath} for user ${userId}`);
      return { success: true, folderPath };
    } catch (error: any) {
      console.error(`[createStaffFolders] Error for ${userName}:`, error.message);
      return { success: false, folderPath: null };
    }
  }

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // PRIVATE HELPERS
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  /**
   * Find existing synced document in GED to avoid duplicates.
   */
  private async findExistingSyncedDoc(input: GEDSyncInput): Promise<any | null> {
    switch (input.source) {
      case DocumentSource.INSCRIPTION:
        if (input.sourceIds?.inscriptionId && input.sourceDocType) {
          return this.documentRepo.findBySourceInscription(
            input.sourceIds.inscriptionId, input.sourceDocType
          );
        }
        break;
      case DocumentSource.STAFF:
        // Use staffDocumentId for unique document lookup (not staffId+docType which would cause overwrites)
        if (input.sourceIds?.staffDocumentId) {
          return this.documentRepo.findBySourceStaffDocumentId(
            input.sourceIds.staffDocumentId
          );
        }
        break;
      case DocumentSource.CHILD_DOCUMENT:
        if (input.sourceIds?.childDocumentId) {
          return this.documentRepo.findBySourceChildDocument(
            input.sourceIds.childDocumentId
          );
        }
        break;
      case DocumentSource.INVOICE:
        if (input.sourceIds?.invoiceId) {
          return this.documentRepo.findBySourceInvoice(
            input.sourceIds.invoiceId
          );
        }
        break;
      case DocumentSource.PHOTO:
        if (input.sourceIds?.photoId) {
          return this.documentRepo.findBySourcePhoto(
            input.sourceIds.photoId
          );
        }
        break;
    }
    return null;
  }

  /**
   * Resolve or create folder hierarchy for GED sync.
   * Handles creating root + nested subfolders.
   */
  private async resolveFolder(
    folderConfig: GEDSyncInput['folder'],
    createdBy: string
  ): Promise<ObjectId | null> {
    const db = getDb();

    // 1. Find or create root folder
    let currentFolder = await db.collection('folders').findOne({
      slug: folderConfig.rootSlug,
      deletedAt: { $exists: false },
    });

    if (!currentFolder) {
      const now = new Date();
      const rootDoc = {
        name: folderConfig.rootName,
        slug: folderConfig.rootSlug,
        parentId: null,
        path: `/${folderConfig.rootSlug}`,
        pathIds: [] as ObjectId[],
        level: 0,
        description: '',
        color: folderConfig.color || '#6b7280',
        icon: folderConfig.icon || 'folder',
        isSystemFolder: true,
        allowedRoles: folderConfig.allowedRoles || ['admin', 'direction'],
        documentCount: 0,
        totalSize: 0,
        createdBy,
        createdAt: now,
      };
      const result = await db.collection('folders').insertOne(rootDoc);
      currentFolder = { ...rootDoc, _id: result.insertedId };
      console.log(`📁 Created root folder: ${folderConfig.rootName}`);
    }

    // 2. Create sub-folders chain
    for (const subName of folderConfig.subFolders) {
      const slug = this.makeSlug(subName);
      currentFolder = await this.findOrCreateSubfolder(
        db, currentFolder, this.capitalizeWords(subName), slug, createdBy, 
        folderConfig.color, folderConfig.staffUserId
      );
      if (!currentFolder) break;
    }

    return currentFolder?._id || null;
  }

  /**
   * Find an existing subfolder or create one.
   */
  private async findOrCreateSubfolder(
    db: any,
    parentFolder: any,
    name: string,
    slug: string,
    createdBy: string,
    color?: string,
    staffUserId?: string
  ): Promise<any> {
    try {
      const existing = await db.collection('folders').findOne({
        parentId: parentFolder._id,
        slug,
        deletedAt: { $exists: false },
      });

      if (existing) {
        // Update metadata with staff_user_id if not present (backward compat)
        if (staffUserId && !existing.metadata?.staff_user_id) {
          await db.collection('folders').updateOne(
            { _id: existing._id },
            { $set: { metadata: { ...existing.metadata, staff_user_id: staffUserId } } }
          );
          return { ...existing, metadata: { ...existing.metadata, staff_user_id: staffUserId } };
        }
        return existing;
      }

      const now = new Date();
      const folderDoc = {
        name,
        slug,
        parentId: parentFolder._id,
        path: `${parentFolder.path}/${slug}`,
        pathIds: [...(parentFolder.pathIds || []), parentFolder._id],
        level: (parentFolder.level || 0) + 1,
        description: '',
        color: color || '#6b7280',
        icon: 'folder',
        isSystemFolder: false,
        allowedRoles: parentFolder.allowedRoles || [],
        documentCount: 0,
        totalSize: 0,
        createdBy,
        createdAt: now,
        metadata: staffUserId ? { staff_user_id: staffUserId } : undefined,
      };

      const result = await db.collection('folders').insertOne(folderDoc);
      console.log(`📁 Created subfolder: ${parentFolder.path}/${slug}` + (staffUserId ? ` [staff: ${staffUserId}]` : ''));
      return { ...folderDoc, _id: result.insertedId };
    } catch (error: any) {
      if (error.code === 11000) {
        // Race condition — folder was created by another process
        return db.collection('folders').findOne({
          parentId: parentFolder._id,
          slug,
          deletedAt: { $exists: false },
        });
      }
      console.error(`❌ Failed to create subfolder ${name}:`, error.message);
      return null;
    }
  }

  /**
   * Generate photo thumbnail using sharp (with fallback).
   */
  private async generateThumbnail(sourcePath: string, originalFilename: string): Promise<string | undefined> {
    const thumbnailsDir = path.join(UPLOADS_ROOT, 'photos', 'thumbnails');
    if (!fs.existsSync(thumbnailsDir)) {
      fs.mkdirSync(thumbnailsDir, { recursive: true });
    }

    const thumbFilename = `${path.basename(originalFilename, path.extname(originalFilename))}_thumb.jpg`;
    const thumbnailPath = path.join(thumbnailsDir, thumbFilename);

    try {
      const sharp = require('sharp');
      await sharp(sourcePath)
        .resize(300, 300, { fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 80 })
        .toFile(thumbnailPath);
      return `photos/thumbnails/${thumbFilename}`;
    } catch {
      try {
        await fs.promises.copyFile(sourcePath, thumbnailPath);
        return `photos/thumbnails/${thumbFilename}`;
      } catch {
        return undefined;
      }
    }
  }

  /**
   * Capitalize each word: "lina lamoly" → "Lina Lamoly"
   */
  private capitalizeWords(name: string): string {
    return name.split(/\s+/).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  }

  /**
   * Generate URL-safe slug: "Émilia Lamoly" → "emilia-lamoly"
   */
  private makeSlug(name: string): string {
    return name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-');
  }
}

// ─── Singleton export ─────────────────────────────────────────

export const unifiedFileService = new UnifiedFileService();
