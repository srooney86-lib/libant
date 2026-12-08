import React, { useEffect, useState } from 'react';
import {
  Copy,
  Check,
  Printer,
  RotateCcw,
  FileText,
  Mic,
  SlidersHorizontal,
  Edit3,
} from 'lucide-react';
import {
  ReportData,
  SimulationOutput,
  UniversityDataset,
} from '../../types/libant';
import {
  BOTTLENECK_META,
  generatePersuasionReport,
} from '../../utils/antEngine';

interface PersuasionReportTabProps {
  dataset: UniversityDataset;
  currentReport: ReportData;
  previousReport: ReportData | null;
  simulationOutput: SimulationOutput;
  onJumpToSimulator: () => void;
}

/**
 * 탭 3: 맞춤형 본부 설득 1페이지 보고서
 * - [결재 보고서(격식체)] vs [위원회 구두 보고용 3분 스피치] 토글
 * - 시뮬레이터(탭 5)에서 설정한 목표치가 3단 논리의 요청안에 실시간 연동
 * - 화면에서 직접 텍스트 편집 가능 + [전체 복사] + [A4 PDF 인쇄](@media print 적용)
 */
export const PersuasionReportTab: React.FC<PersuasionReportTabProps> = ({
  dataset,
  currentReport,
  previousReport,
  simulationOutput,
  onJumpToSimulator,
}) => {
  const [format, setFormat] = useState<'formal' | 'speech'>('formal');
  const [copied, setCopied] = useState(false);

  // 편집 가능한 보고서 상태
  const [draft, setDraft] = useState(() =>
    generatePersuasionReport(
      dataset,
      currentReport,
      previousReport,
      simulationOutput,
      'formal'
    )
  );

  // 대학, 연도, 포맷, 시뮬레이터 목표치가 바뀔 때마다 보고서 초안을 실시간 갱신
  useEffect(() => {
    setDraft(
      generatePersuasionReport(
        dataset,
        currentReport,
        previousReport,
        simulationOutput,
        format
      )
    );
  }, [dataset, currentReport, previousReport, simulationOutput, format]);

  const handleReset = () => {
    setDraft(
      generatePersuasionReport(
        dataset,
        currentReport,
        previousReport,
        simulationOutput,
        format
      )
    );
  };

  const handleCopyAll = async () => {
    const fullText = [
      `제목: ${draft.title}`,
      `수신: ${draft.recipient}`,
      '',
      draft.section1Title,
      draft.section1Body,
      '',
      draft.section2Title,
      draft.section2Body,
      '',
      draft.section3Title,
      draft.section3Body,
      '',
      draft.closingNote,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(fullText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // 클립보드 권한 제한 시 대체 처리
      window.alert('클립보드 복사에 실패했습니다. 텍스트를 직접 선택해 복사해 주세요.');
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const meta = BOTTLENECK_META[dataset.primaryBottleneck];
  const todayStr = new Date().toLocaleDateString('ko-KR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return (
    <div className="space-y-5">
      {/* 상단 툴바 (인쇄 시 숨김) */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        {/* 격식체 vs 3분 스피치 토글 */}
        <div className="inline-flex rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setFormat('formal')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              format === 'formal'
                ? 'bg-[#1E3A8A] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            <span>결재 보고서 (격식체)</span>
          </button>
          <button
            type="button"
            onClick={() => setFormat('speech')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              format === 'speech'
                ? 'bg-[#1E3A8A] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Mic className="h-3.5 w-3.5" />
            <span>위원회 구두 보고용 3분 스피치</span>
          </button>
        </div>

        {/* 액션 버튼 */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onJumpToSimulator}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>시뮬레이터 목표치 조정</span>
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>초안 복원</span>
          </button>
          <button
            type="button"
            onClick={handleCopyAll}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                <span className="text-emerald-700">복사 완료</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>전체 복사</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E3A8A] px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-900"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>A4 PDF 인쇄</span>
          </button>
        </div>
      </div>

      {/* 실시간 연동 및 직접 편집 안내 */}
      <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-100 bg-blue-50/70 px-4 py-2.5 text-xs text-[#1E3A8A]">
        <div className="flex items-center gap-2">
          <Edit3 className="h-4 w-4 shrink-0" />
          <span>
            아래 A4 보고서의 제목과 본문은 <strong>클릭하여 직접 수정</strong>할 수 있으며,{' '}
            <strong>[A4 PDF 인쇄]</strong> 시 헤더와 메뉴를 제외한 보고서 본문만 깔끔하게 출력됩니다.
          </span>
        </div>
        <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
          시뮬레이터 실시간 연동: {simulationOutput.budgetRequiredText}
        </span>
      </div>

      {/* A4 1페이지 결재 보고서 본문 (인쇄 시 이 영역만 출력) */}
      <div className="print-only-report mx-auto max-w-[820px] rounded-2xl border border-slate-300 bg-white p-8 shadow-md sm:p-10">
        {/* 상단 문서 분류 및 결재란 */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-[#1E3A8A] pb-5">
          <div className="space-y-1">
            <div className="inline-block rounded bg-[#1E3A8A] px-2.5 py-0.5 text-[11px] font-bold tracking-wider text-white">
              {format === 'formal' ? '대학본부 보고 · 결재안' : '위원회 구두 보고 3분 스크립트'}
            </div>
            <div className="text-xs text-slate-500">
              작성일: {todayStr} | 진단 기준: {currentReport.year}년 대학도서관 평가 ({meta.label})
            </div>
          </div>

          {format === 'formal' && (
            <table className="border-collapse border border-slate-400 text-center text-[11px]">
              <tbody>
                <tr className="bg-slate-50">
                  <td className="border border-slate-400 px-2.5 py-1 font-semibold text-slate-700">
                    담당
                  </td>
                  <td className="border border-slate-400 px-2.5 py-1 font-semibold text-slate-700">
                    팀장
                  </td>
                  <td className="border border-slate-400 px-2.5 py-1 font-semibold text-slate-700">
                    도서관장
                  </td>
                  <td className="border border-slate-400 px-2.5 py-1 font-semibold text-slate-700">
                    총장
                  </td>
                </tr>
                <tr>
                  <td className="h-10 w-14 border border-slate-400" />
                  <td className="h-10 w-14 border border-slate-400" />
                  <td className="h-10 w-14 border border-slate-400" />
                  <td className="h-10 w-14 border border-slate-400" />
                </tr>
              </tbody>
            </table>
          )}
        </div>

        {/* 수신처 및 제목 (직접 편집 가능) */}
        <div className="mt-5 space-y-2.5 border-b border-slate-200 pb-5">
          <div className="flex items-baseline gap-2 text-xs sm:text-sm">
            <span className="w-12 shrink-0 font-bold text-slate-500">수 신:</span>
            <div
              contentEditable
              suppressContentEditableWarning
              onBlur={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  recipient: e.currentTarget.textContent ?? prev.recipient,
                }))
              }
              className="flex-1 rounded px-1.5 py-0.5 font-semibold text-slate-800 outline-none focus:bg-blue-50/50 focus:ring-1 focus:ring-[#1E3A8A]"
            >
              {draft.recipient}
            </div>
          </div>

          <div className="flex items-baseline gap-2 text-sm sm:text-base">
            <span className="w-12 shrink-0 font-bold text-slate-500">제 목:</span>
            <div
              contentEditable
              suppressContentEditableWarning
              onBlur={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  title: e.currentTarget.textContent ?? prev.title,
                }))
              }
              className="flex-1 rounded px-1.5 py-0.5 font-extrabold text-[#1E3A8A] outline-none focus:bg-blue-50/50 focus:ring-1 focus:ring-[#1E3A8A]"
            >
              {draft.title}
            </div>
          </div>
        </div>

        {/* 3단 설득 논리 본문 */}
        <div className="mt-6 space-y-5">
          <EditableSection
            title={draft.section1Title}
            body={draft.section1Body}
            accentClass="border-l-[#DC2626]"
            onChangeBody={(val) => setDraft((p) => ({ ...p, section1Body: val }))}
          />
          <EditableSection
            title={draft.section2Title}
            body={draft.section2Body}
            accentClass="border-l-[#D97706]"
            onChangeBody={(val) => setDraft((p) => ({ ...p, section2Body: val }))}
          />
          <EditableSection
            title={draft.section3Title}
            body={draft.section3Body}
            accentClass="border-l-[#059669]"
            onChangeBody={(val) => setDraft((p) => ({ ...p, section3Body: val }))}
          />
        </div>

        {/* 시뮬레이터 핵심 KPI 요약 테이블 */}
        <div className="mt-6 overflow-hidden rounded-xl border border-slate-200">
          <div className="bg-slate-100 px-4 py-2 text-xs font-bold text-slate-800">
            [참고] 자원 투입 시뮬레이션 기반 핵심 지표 개선 목표 ({simulationOutput.budgetRequiredText})
          </div>
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="px-3.5 py-2 text-left font-semibold">핵심 지표</th>
                <th className="px-3.5 py-2 text-center font-semibold">현재 ({currentReport.year}년)</th>
                <th className="px-3.5 py-2 text-center font-semibold">투입 후 목표</th>
                <th className="px-3.5 py-2 text-right font-semibold">법령 / 그룹 기준</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {simulationOutput.kpiComparisons.map((kpi) => (
                <tr key={kpi.label}>
                  <td className="px-3.5 py-2 font-medium text-slate-800">{kpi.label}</td>
                  <td className="px-3.5 py-2 text-center text-slate-600">{kpi.current}</td>
                  <td className="px-3.5 py-2 text-center font-bold text-[#059669]">
                    {kpi.projected}
                  </td>
                  <td className="px-3.5 py-2 text-right text-slate-500">
                    {kpi.benchmarkLabel}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* 하단 결어 및 붙임 */}
        <div
          contentEditable
          suppressContentEditableWarning
          onBlur={(e) =>
            setDraft((prev) => ({
              ...prev,
              closingNote: e.currentTarget.textContent ?? prev.closingNote,
            }))
          }
          className="mt-6 border-t border-slate-200 pt-4 text-xs leading-relaxed text-slate-600 outline-none focus:bg-blue-50/50"
        >
          {draft.closingNote}
        </div>
      </div>
    </div>
  );
};

/** 직접 편집 가능한 보고서 섹션 컴포넌트 */
const EditableSection: React.FC<{
  title: string;
  body: string;
  accentClass: string;
  onChangeBody: (value: string) => void;
}> = ({ title, body, accentClass, onChangeBody }) => (
  <section className={`border-l-4 pl-4 ${accentClass}`}>
    <h3 className="mb-1.5 text-sm font-bold text-slate-900">{title}</h3>
    <div
      contentEditable
      suppressContentEditableWarning
      onBlur={(e) => onChangeBody(e.currentTarget.innerText)}
      className="whitespace-pre-line rounded-lg border border-transparent px-2 py-1.5 text-xs leading-6 text-slate-700 outline-none transition hover:border-slate-200 focus:border-[#1E3A8A] focus:bg-blue-50/30 sm:text-[13px]"
    >
      {body}
    </div>
  </section>
);
