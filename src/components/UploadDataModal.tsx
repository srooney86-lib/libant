import React, { useState } from 'react';
import {
  X,
  FileUp,
  FileText,
  Sparkles,
  Calculator,
  AlertCircle,
  Loader2,
  Trash2,
} from 'lucide-react';
import { RawMetrics, UniversityDataset } from '../types/libant';
import {
  analyzePdfReportsWithGemini,
  extractTextFromPdf,
} from '../utils/pdfGeminiService';
import { buildReportFromMetrics, detectBottlenecks } from '../utils/antEngine';

interface UploadDataModalProps {
  isOpen: boolean;
  apiKey: string;
  onClose: () => void;
  onOpenApiModal: () => void;
  onDatasetCreated: (dataset: UniversityDataset) => void;
}

/** 수치 직접 입력 초기 기본값 */
const INITIAL_MANUAL_METRICS: RawMetrics = {
  enrolledStudents: 9800,
  totalUniversityBudget: 95000,
  materialsBudget: 820,
  materialsBudgetPerStudent: 83673,
  materialsBudgetRatio: 0.86,
  annualAddedBooksPerStudent: 1.55,
  totalStaff: 21,
  fullTimeLibrarians: 14,
  staffPer1000Students: 2.14,
  fullTimeLibrarianRatio: 66.7,
  educationParticipationRate: 19.5,
  educationSessionsPerYear: 36,
  loansPerStudent: 4.9,
  fullTextDownloadsPerStudent: 34.5,
  facilityInvestment3Yr: 420,
  facilityInvestmentPerStudent: 42857,
  spaceSatisfactionScore: 3.65,
  directorCommitteeCount: 3,
};

/**
 * 다년도 PDF 보고서 업로드(pdfjs-dist + Gemini API) 및
 * PDF 없이 핵심 수치를 직접 입력할 수 있는 통합 모달
 */
export const UploadDataModal: React.FC<UploadDataModalProps> = ({
  isOpen,
  apiKey,
  onClose,
  onOpenApiModal,
  onDatasetCreated,
}) => {
  const [modalTab, setModalTab] = useState<'pdf' | 'manual'>('pdf');

  // PDF 업로드 상태
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [pdfUnivName, setPdfUnivName] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  // 수치 직접 입력 상태
  const [manualUnivName, setManualUnivName] = useState('우리 대학 도서관 (직접 입력)');
  const [manualYear, setManualYear] = useState(2023);
  const [manualMetrics, setManualMetrics] = useState<RawMetrics>(INITIAL_MANUAL_METRICS);

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    if (files.length === 0) return;
    setSelectedFiles((prev) => [...prev, ...files]);
    setErrorMessage('');
  };

  const removeFile = (index: number) => {
    setSelectedFiles((prev) => prev.filter((_, idx) => idx !== index));
  };

  /** PDF 텍스트 추출 후 Gemini API로 전체 ANT 데이터 생성 */
  const handleAnalyzePdfs = async () => {
    setErrorMessage('');
    if (selectedFiles.length === 0) {
      setErrorMessage('분석할 대학도서관 평가 보고서 PDF를 1개 이상 선택해 주세요.');
      return;
    }
    if (!apiKey.trim()) {
      setErrorMessage(
        'PDF 자동 분석에는 Gemini API 키가 필요합니다. 먼저 API 키를 설정하거나 [수치 직접 입력] 탭을 이용해 주세요.'
      );
      return;
    }

    setIsAnalyzing(true);
    try {
      const extractedFiles: Array<{ fileName: string; text: string }> = [];
      for (let i = 0; i < selectedFiles.length; i += 1) {
        const file = selectedFiles[i];
        setProgressText(
          `[${i + 1}/${selectedFiles.length}] "${file.name}"에서 텍스트 추출 중 (pdfjs-dist)...`
        );
        const text = await extractTextFromPdf(file);
        extractedFiles.push({ fileName: file.name, text });
      }

      setProgressText(
        'Gemini 2.5 Flash가 ANT 네트워크·사각지대·연도별 지표·반박 스크립트를 생성 중입니다...'
      );
      const dataset = await analyzePdfReportsWithGemini({
        extractedFiles,
        apiKey,
        customUnivName: pdfUnivName,
        onProgress: (msg) => setProgressText(msg),
      });

      onDatasetCreated(dataset);
      setSelectedFiles([]);
      setPdfUnivName('');
      onClose();
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'PDF 분석 중 오류가 발생했습니다.'
      );
    } finally {
      setIsAnalyzing(false);
      setProgressText('');
    }
  };

  /** 수치 직접 입력 필드 변경 시 파생 비율/1인당 수치를 자동 재계산 */
  const updateMetricField = (field: keyof RawMetrics, value: number) => {
    const safeVal = Number.isFinite(value) ? value : 0;
    setManualMetrics((prev) => {
      const next = { ...prev, [field]: safeVal };
      const students = Math.max(next.enrolledStudents, 1);
      const univBudget = Math.max(next.totalUniversityBudget, 1);

      if (
        field === 'enrolledStudents' ||
        field === 'materialsBudget' ||
        field === 'totalUniversityBudget'
      ) {
        next.materialsBudgetPerStudent = Math.round(
          (next.materialsBudget * 1_000_000) / students
        );
        next.materialsBudgetRatio = Number(
          ((next.materialsBudget / univBudget) * 100).toFixed(2)
        );
      }
      if (
        field === 'enrolledStudents' ||
        field === 'totalStaff' ||
        field === 'fullTimeLibrarians'
      ) {
        next.staffPer1000Students = Number(((next.totalStaff / students) * 1000).toFixed(2));
        next.fullTimeLibrarianRatio = Number(
          ((next.fullTimeLibrarians / Math.max(next.totalStaff, 1)) * 100).toFixed(1)
        );
      }
      if (field === 'enrolledStudents' || field === 'facilityInvestment3Yr') {
        next.facilityInvestmentPerStudent = Math.round(
          (next.facilityInvestment3Yr * 1_000_000) / students
        );
      }
      return next;
    });
  };

  /** 수치 직접 입력 결과로 즉시 UniversityDataset 합성 */
  const handleSubmitManual = (e: React.FormEvent) => {
    e.preventDefault();
    const report = buildReportFromMetrics({
      year: manualYear,
      metrics: manualMetrics,
      universityName: manualUnivName.trim() || '직접 입력 대학도서관',
    });
    const { primary, secondary } = detectBottlenecks(report.domains, report.metrics);

    const newDataset: UniversityDataset = {
      id: `manual-${Date.now()}`,
      universityName: manualUnivName.trim() || '직접 입력 대학도서관',
      universityType: `직접 입력 진단 · 재학생 ${manualMetrics.enrolledStudents.toLocaleString()}명`,
      primaryBottleneck: primary,
      secondaryBottleneck: secondary,
      reports: [report],
      source: 'manual',
    };

    onDatasetCreated(newDataset);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* 모달 헤더 */}
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              우리 대학 평가 보고서 업로드 & 수치 직접 입력
            </h2>
            <p className="text-xs text-slate-500">
              실제 대학 자체진단 보고서 PDF(다년도 지원)를 분석하거나 핵심 수치를 직접 입력해 즉시 진단합니다.
            </p>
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

        {/* 내부 모드 전환 탭 */}
        <div className="flex border-b border-slate-100 bg-slate-50 px-6 pt-2">
          <button
            type="button"
            onClick={() => setModalTab('pdf')}
            className={`flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-xs font-semibold transition ${
              modalTab === 'pdf'
                ? 'border-[#1E3A8A] text-[#1E3A8A]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <FileUp className="h-4 w-4" />
            <span>PDF 보고서 업로드 (다년도 지원)</span>
          </button>
          <button
            type="button"
            onClick={() => setModalTab('manual')}
            className={`flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-xs font-semibold transition ${
              modalTab === 'manual'
                ? 'border-[#1E3A8A] text-[#1E3A8A]'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Calculator className="h-4 w-4" />
            <span>수치 직접 입력 (API 키 불필요)</span>
          </button>
        </div>

        {/* 스크롤 본문 */}
        <div className="overflow-y-auto p-6">
          {modalTab === 'pdf' ? (
            <div className="space-y-4">
              {!apiKey && (
                <div className="flex items-start justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <div>
                      <p className="font-semibold">Gemini API 키가 아직 설정되지 않았습니다.</p>
                      <p className="mt-0.5 text-amber-800">
                        PDF 자동 분석을 사용하려면 API 키를 입력하거나, 상단의{' '}
                        <strong>[수치 직접 입력]</strong> 탭을 이용하세요.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenApiModal}
                    className="shrink-0 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
                  >
                    API 키 설정
                  </button>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  대학명 / 익명 표기 (선택 사항 · 비워두면 PDF에서 자동 추출)
                </label>
                <input
                  type="text"
                  value={pdfUnivName}
                  onChange={(e) => setPdfUnivName(e.target.value)}
                  placeholder="예: C대학교 중앙도서관"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#1E3A8A] focus:ring-2 focus:ring-[#1E3A8A]/20"
                />
              </div>

              {/* 파일 드롭존 */}
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-6 py-8 text-center transition hover:border-[#1E3A8A] hover:bg-blue-50/30">
                <FileUp className="mb-2 h-8 w-8 text-[#1E3A8A]" />
                <span className="text-sm font-semibold text-slate-800">
                  대학도서관 자체진단 보고서 PDF 선택 (1개 또는 연도별 다중 선택 가능)
                </span>
                <span className="mt-1 text-xs text-slate-500">
                  예: 2020년_자체진단보고서.pdf + 2023년_자체진단보고서.pdf 동시 업로드 지원
                </span>
                <input
                  type="file"
                  accept=".pdf,application/pdf"
                  multiple
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>

              {/* 선택된 파일 목록 */}
              {selectedFiles.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-slate-700">
                    선택된 PDF ({selectedFiles.length}개)
                  </div>
                  {selectedFiles.map((file, idx) => (
                    <div
                      key={`${file.name}-${idx}`}
                      className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2 truncate">
                        <FileText className="h-4 w-4 shrink-0 text-[#1E3A8A]" />
                        <span className="truncate font-medium text-slate-800">
                          {file.name}
                        </span>
                        <span className="text-slate-400">
                          ({(file.size / 1024 / 1024).toFixed(2)} MB)
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeFile(idx)}
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        aria-label="파일 제거"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {progressText && (
                <div className="flex items-center gap-2 rounded-lg bg-blue-50 px-3.5 py-2.5 text-xs font-medium text-[#1E3A8A]">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>{progressText}</span>
                </div>
              )}

              {errorMessage && (
                <div className="flex items-start gap-2 rounded-lg bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={isAnalyzing}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  닫기
                </button>
                <button
                  type="button"
                  onClick={handleAnalyzePdfs}
                  disabled={isAnalyzing || selectedFiles.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-900 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isAnalyzing ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4 text-emerald-300" />
                  )}
                  <span>{isAnalyzing ? 'AI 진단 생성 중...' : 'PDF 분석 및 ANT 진단 실행'}</span>
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmitManual} className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    대학도서관 명칭
                  </label>
                  <input
                    type="text"
                    value={manualUnivName}
                    onChange={(e) => setManualUnivName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#1E3A8A]"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    평가 연도
                  </label>
                  <input
                    type="number"
                    value={manualYear}
                    onChange={(e) => setManualYear(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#1E3A8A]"
                    min={2015}
                    max={2035}
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <NumberField
                  label="재학생 수 (명)"
                  value={manualMetrics.enrolledStudents}
                  onChange={(v) => updateMetricField('enrolledStudents', v)}
                />
                <NumberField
                  label="대학 총결산액 (백만원)"
                  value={manualMetrics.totalUniversityBudget}
                  onChange={(v) => updateMetricField('totalUniversityBudget', v)}
                />
                <NumberField
                  label="연간 자료구입비 (백만원)"
                  value={manualMetrics.materialsBudget}
                  onChange={(v) => updateMetricField('materialsBudget', v)}
                />
                <NumberField
                  label="1인당 연간 증가 책 수 (권)"
                  step={0.05}
                  value={manualMetrics.annualAddedBooksPerStudent}
                  onChange={(v) => updateMetricField('annualAddedBooksPerStudent', v)}
                />
                <NumberField
                  label="도서관 총 직원 수 (명)"
                  value={manualMetrics.totalStaff}
                  onChange={(v) => updateMetricField('totalStaff', v)}
                />
                <NumberField
                  label="정규직 사서 수 (명)"
                  value={manualMetrics.fullTimeLibrarians}
                  onChange={(v) => updateMetricField('fullTimeLibrarians', v)}
                />
                <NumberField
                  label="이용자 교육 참가율 (%)"
                  step={0.5}
                  value={manualMetrics.educationParticipationRate}
                  onChange={(v) => updateMetricField('educationParticipationRate', v)}
                />
                <NumberField
                  label="1인당 대출 책 수 (권)"
                  step={0.1}
                  value={manualMetrics.loansPerStudent}
                  onChange={(v) => updateMetricField('loansPerStudent', v)}
                />
                <NumberField
                  label="1인당 원문 다운로드 (건)"
                  step={0.5}
                  value={manualMetrics.fullTextDownloadsPerStudent}
                  onChange={(v) => updateMetricField('fullTextDownloadsPerStudent', v)}
                />
                <NumberField
                  label="최근 3년 시설투자비 (백만원)"
                  value={manualMetrics.facilityInvestment3Yr}
                  onChange={(v) => updateMetricField('facilityInvestment3Yr', v)}
                />
                <NumberField
                  label="공간 만족도 (5점 만점)"
                  step={0.05}
                  max={5}
                  value={manualMetrics.spaceSatisfactionScore}
                  onChange={(v) => updateMetricField('spaceSatisfactionScore', v)}
                />
                <NumberField
                  label="관장 주요 위원회 참여 (개)"
                  value={manualMetrics.directorCommitteeCount}
                  onChange={(v) => updateMetricField('directorCommitteeCount', v)}
                />
              </div>

              {/* 자동 계산 프리뷰 */}
              <div className="grid grid-cols-3 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                <div>
                  <span className="text-slate-500">자동 산출 1인당 자료구입비</span>
                  <div className="font-bold text-slate-900">
                    {manualMetrics.materialsBudgetPerStudent.toLocaleString()}원
                  </div>
                </div>
                <div>
                  <span className="text-slate-500">1,000명당 직원 / 정규직 비율</span>
                  <div className="font-bold text-slate-900">
                    {manualMetrics.staffPer1000Students}명 / {manualMetrics.fullTimeLibrarianRatio}%
                  </div>
                </div>
                <div>
                  <span className="text-slate-500">총결산 대비 자료구입비</span>
                  <div className="font-bold text-slate-900">
                    {manualMetrics.materialsBudgetRatio}%
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  취소
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-500"
                >
                  <Calculator className="h-4 w-4" />
                  <span>입력 수치로 즉시 ANT 진단 생성</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

/** 숫자 입력 필드 공통 서브컴포넌트 */
const NumberField: React.FC<{
  label: string;
  value: number;
  step?: number;
  max?: number;
  onChange: (value: number) => void;
}> = ({ label, value, step = 1, max, onChange }) => (
  <div>
    <label className="mb-1 block text-[11px] font-semibold text-slate-600">{label}</label>
    <input
      type="number"
      step={step}
      min={0}
      max={max}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value) || 0)}
      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm text-slate-900 outline-none focus:border-[#1E3A8A]"
    />
  </div>
);
