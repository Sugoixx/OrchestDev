import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { generateId } from '../utils/id-gen';
import { MAX_FILE_SIZE_BYTES } from '../../config/settings';

// Create uploads directory if it doesn't exist
const uploadsDir = path.join(__dirname, '../../../uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Configure storage
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    // Create subdirectories by type/context
    let subDir = req.params.id || 'temp';

    // Detect photo uploads
    if (req.baseUrl?.includes('/photos') || req.originalUrl?.includes('/photos')) {
      subDir = 'photos/temp';
    }
    // Detect inscription uploads — temp before unifiedFileService moves to inscriptions/insc_XXX
    else if (req.baseUrl?.includes('/inscriptions') || req.originalUrl?.includes('/inscriptions')) {
      subDir = 'inscriptions/temp';
    }
    // Detect document management uploads
    else if (req.baseUrl?.includes('/documents') || req.originalUrl?.includes('/documents')) {
      subDir = 'documents/temp';
    }
    // Detect recruitment uploads (route path contains /recruitment/)
    else if (req.baseUrl?.includes('/recruitment') || req.originalUrl?.includes('/recruitment')) {
      subDir = 'recruitment';
    }
    // Detect staff documents - use user_id from params OR from authenticated user
    else if (req.baseUrl?.includes('/staff-documents') || req.originalUrl?.includes('/staff-documents')) {
      const userId = req.params.id || req.params.user_id || (req as any).currentUser?.user_id || 'temp';
      subDir = `staff/${userId}`;
    }

    const uploadDir = path.join(uploadsDir, subDir);

    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }

    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    // Generate unique filename
    const uniqueSuffix = `${Date.now()}-${generateId('file')}`;
    const ext = path.extname(file.originalname);
    const name = path.basename(file.originalname, ext);
    cb(null, `${name}-${uniqueSuffix}${ext}`);
  },
});

// File filter
const fileFilter = (req: any, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
  // Allow common document types
  const allowedMimes = [
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/gif',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ];

  if (allowedMimes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error(`File type not supported: ${file.mimetype}`));
  }
};

// Create multer instance
export const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
  },
});

/**
 * Generate file URL for serving
 * Returns /api/uploads/{relativePath} — in dev Vite rewrites to /uploads, in prod nginx handles it
 */
export function getFileUrl(filePath: string): string {
  // Extract relative path from absolute path
  const relativePath = path.relative(uploadsDir, filePath);
  return `/api/uploads/${relativePath.replace(/\\/g, '/')}`;
}

/**
 * Get absolute file path from URL
 */
export function getFilePath(fileUrl: string): string {
  // Support multiple URL patterns for backward compatibility
  const patterns = [
    /^\/api\/uploads\/(.+)$/,                  // New unified format with /api prefix
    /^\/uploads\/(.+)$/,                       // Direct uploads (backend internal)
    /^\/inscriptions\/files\/(.+)$/,           // Legacy inscriptions
    /^\/api\/inscriptions\/files\/(.+)$/,      // Legacy with /api
    /^\/api\/documents\/file\/(.+)$/,          // Old legacy format
  ];
  for (const pattern of patterns) {
    const match = fileUrl.match(pattern);
    if (match) {
      return path.join(uploadsDir, match[1]);
    }
  }
  return '';
}
