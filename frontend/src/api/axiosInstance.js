import axios from 'axios';

export const TOKEN_STORAGE_KEY = 'zarsanj_token';
export const UNAUTHORIZED_EVENT = 'zarsanj:unauthorized';

export class ApiError extends Error {
  constructor(message, { status = 0, code = 'network_error', details = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function getStoredToken() {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredToken(token) {
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors (e.g. private browsing restrictions)
  }
}

export function clearStoredToken() {
  setStoredToken('');
}

const axiosInstance = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 20000,
  headers: {
    'Content-Type': 'application/json',
  },
});

axiosInstance.interceptors.request.use((config) => {
  const token = getStoredToken();
  if (token) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

function extractErrorPayload(data) {
  if (data && typeof data === 'object' && data.error && typeof data.error === 'object') {
    return {
      code: data.error.code || 'unknown_error',
      message: data.error.message || 'خطایی رخ داد',
    };
  }
  return null;
}

axiosInstance.interceptors.response.use(
  (response) => response,
  async (error) => {
    const status = error.response?.status || 0;
    const requestUrl = String(error.config?.url || '');
    const isLoginRequest = requestUrl.includes('/auth/login');

    let payload = extractErrorPayload(error.response?.data);

    // When requesting CSV blobs, error bodies may arrive as a Blob containing JSON.
    if (!payload && error.response?.data instanceof Blob) {
      try {
        const text = await error.response.data.text();
        payload = extractErrorPayload(JSON.parse(text));
      } catch {
        payload = null;
      }
    }

    if (status === 401 && !isLoginRequest) {
      clearStoredToken();
      window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT));
    }

    if (!error.response) {
      return Promise.reject(
        new ApiError('ارتباط با سرور برقرار نشد. وضعیت سرور را بررسی کنید.', {
          status: 0,
          code: 'network_error',
        })
      );
    }

    const fallbackMessage =
      status === 401
        ? 'نام کاربری یا رمز عبور نادرست است یا نشست شما منقضی شده است.'
        : status === 403
          ? 'شما مجوز انجام این عملیات را ندارید.'
          : status === 404
            ? 'مورد درخواستی یافت نشد.'
            : status === 409
              ? 'این رکورد با داده‌های موجود تداخل دارد.'
              : 'خطایی در پردازش درخواست رخ داد.';

    return Promise.reject(
      new ApiError(payload?.message || fallbackMessage, {
        status,
        code: payload?.code || 'http_error',
        details: error.response?.data || null,
      })
    );
  }
);

function parseFilenameFromDisposition(header, fallback) {
  if (!header) return fallback;
  const match = header.match(/filename\*?=(?:UTF-8'')?"?([^";\n]+)"?/i);
  if (match && match[1]) {
    try {
      return decodeURIComponent(match[1].trim());
    } catch {
      return match[1].trim();
    }
  }
  return fallback;
}

export async function downloadCsv(path, params = {}, fallbackFilename = 'export.csv') {
  const response = await axiosInstance.get(path, {
    params: { ...params, format: 'csv' },
    responseType: 'blob',
  });
  const filename = parseFilenameFromDisposition(
    response.headers?.['content-disposition'],
    fallbackFilename
  );
  saveBlob(response.data, filename);
}

export function saveBlob(blob, filename) {
  const blobUrl = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => window.URL.revokeObjectURL(blobUrl), 1000);
}

export default axiosInstance;
