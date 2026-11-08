import { basename } from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { errorMessage } from '../services/errors.js';
import { resolveLocale, translate } from '../../shared/i18n.js';

// Vite emits content-hashed file names under /assets, so their bytes never change for a given URL.
const HASHED_ASSET = /^[\w.-]+-[\w-]{8,}\.(?:js|css|woff2?|png|jpe?g|webp|avif|gif|svg)$/;

type HttpError = {
  name?: unknown; code?: unknown; status?: unknown; statusCode?: unknown;
  expose?: unknown; type?: unknown; message?: unknown;
};

/** Cache hashed build assets for a year; always revalidate the HTML shell and other public files. */
export const staticAssetOptions: NonNullable<Parameters<typeof express.static>[1]> = {
  index: false,
  setHeaders(res, filePath) {
    res.setHeader(
      'Cache-Control',
      HASHED_ASSET.test(basename(filePath)) ? 'public, max-age=31536000, immutable' : 'no-cache'
    );
  },
};

/**
 * The SPA shell must be revalidated so a new deploy is picked up instead of stale chunk names.
 * Sending relative to `root` keeps the dotfile guard off the install path (e.g. ~/.local/...).
 */
export function sendSpaShell(distDir: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile('index.html', { root: distDir }, (error) => { if (error) next(error); });
  };
}

/** Unknown API paths are client errors, not SPA routes. */
export function apiNotFound(req: Request, res: Response) {
  res.status(404).json({ error: req.t('backend.server.notFound') });
}

function clientErrorStatus(error: HttpError): number | null {
  // Upload limit violations (multer) carry a code but no HTTP status.
  if (error.name === 'MulterError') return error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
  const status = Number(error.status ?? error.statusCode);
  return Number.isInteger(status) && status >= 400 && status < 500 ? status : null;
}

/**
 * Body parser, upload and other HTTP errors keep their 4xx status with a localized message.
 * Unexpected failures stay 500 and keep the existing route-message contract.
 */
export function errorHandler(error: unknown, req: Request, res: Response, next: NextFunction) {
  if (res.headersSent) {
    next(error);
    return;
  }

  // Errors can be raised before the locale middleware ran; never let translation itself throw here.
  const t = typeof req.t === 'function'
    ? (key: string) => req.t(key)
    : (key: string) => translate(resolveLocale(req.headers['accept-language']), key);
  const httpError = (error && typeof error === 'object' ? error : {}) as HttpError;
  const status = clientErrorStatus(httpError);
  if (status) {
    const message = httpError.type === 'entity.parse.failed'
      ? t('backend.server.invalidJson')
      : status === 413
        ? t('backend.server.payloadTooLarge')
        : (httpError.expose || httpError.name === 'MulterError') && typeof httpError.message === 'string'
          ? httpError.message
          : t('backend.server.badRequest');
    res.status(status).json({ error: message });
    return;
  }

  console.error('[server] unhandled request error', error);
  res.status(500).json({ error: errorMessage(error) || t('backend.server.internal') });
}
