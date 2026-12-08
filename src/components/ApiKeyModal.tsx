import React, { useState, useEffect } from 'react';
import { X, KeyRound, ShieldCheck, Trash2, ExternalLink } from 'lucide-react';
import { GEMINI_API_KEY_STORAGE } from '../utils/pdfGeminiService';

interface ApiKeyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApiKeyChange: (key: string) => void;
}

/**
 * Gemini API 키 설정 모달
 * - 브라우저 localStorage에만 안전하게 저장되며 외부 서버로 전송되지 않습니다.
 * - PDF 보고서 자동 분석(gemini-2.5-flash)에 사용됩니다.
 */
export const ApiKeyModal: React.FC<ApiKeyModalProps> = ({
  isOpen,
  onClose,
  onApiKeyChange,
}) => {
  const [inputKey, setInputKey] = useState('');
  const [savedNotice, setSavedNotice] = useState('');

  useEffect(() => {
    if (isOpen) {
      const stored = localStorage.getItem(GEMINI_API_KEY_STORAGE) ?? '';
      setInputKey(stored);
      setSavedNotice('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputKey.trim();
    if (!trimmed) {
      localStorage.removeItem(GEMINI_API_KEY_STORAGE);
      onApiKeyChange('');
      setSavedNotice('API 키가 삭제되었습니다.');
      return;
    }
    localStorage.setItem(GEMINI_API_KEY_STORAGE, trimmed);
    onApiKeyChange(trimmed);
    setSavedNotice('API 키가 브라우저(localStorage)에 안전하게 저장되었습니다.');
    setTimeout(() => {
      onClose();
    }, 600);
  };

  const handleClear = () => {
    localStorage.removeItem(GEMINI_API_KEY_STORAGE);
    setInputKey('');
    onApiKeyChange('');
    setSavedNotice('저장된 API 키를 초기화했습니다.');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* 모달 헤더 */}
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#1E3A8A]/10 text-[#1E3A8A]">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Gemini API 키 설정</h2>
              <p className="text-xs text-slate-500">
                실제 대학 PDF 자체진단 보고서 자동 파싱(gemini-2.5-flash)에 사용됩니다.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="닫기"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 모달 본문 */}
        <form onSubmit={handleSave} className="space-y-4 p-6">
          <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-3.5 text-xs leading-relaxed text-slate-700">
            <div className="mb-1 flex items-center gap-1.5 font-semibold text-[#1E3A8A]">
              <ShieldCheck className="h-4 w-4" />
              <span>로컬 전용 보안 안내</span>
            </div>
            입력하신 API 키는 현재 사용 중인 브라우저의{' '}
            <code className="rounded bg-white px-1 py-0.5 text-[11px]">localStorage</code>에만
            저장되며, 별도의 중계 서버 없이 브라우저에서 Google Gemini API로 직접 통신합니다.
            데모 데이터 체험 및 수치 직접 입력 기능은 API 키 없이도 100% 사용할 수 있습니다.
          </div>

          <div>
            <label
              htmlFor="gemini-api-key"
              className="mb-1.5 block text-sm font-semibold text-slate-800"
            >
              Google Gemini API Key
            </label>
            <input
              id="gemini-api-key"
              type="password"
              value={inputKey}
              onChange={(e) => setInputKey(e.target.value)}
              placeholder="AIzaSy..."
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-[#1E3A8A] focus:ring-2 focus:ring-[#1E3A8A]/20"
            />
            <a
              href="https://aistudio.google.com/app/apikey"
              target="_blank"
              rel="noreferrer"
              className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-[#1E3A8A] hover:underline"
            >
              <span>Google AI Studio에서 무료 API 키 발급받기</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>

          {savedNotice && (
            <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
              {savedNotice}
            </p>
          )}

          <div className="flex items-center justify-between border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={handleClear}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-red-50 hover:text-red-600"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>키 삭제</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                취소
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-900"
              >
                저장하기
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
