import React, { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Copy,
  Check,
  ShieldAlert,
  Scale,
  Lightbulb,
  MessageSquareQuote,
} from 'lucide-react';
import { ReportData, UniversityDataset } from '../../types/libant';
import { BOTTLENECK_META } from '../../utils/antEngine';

interface RebuttalScriptTabProps {
  dataset: UniversityDataset;
  report: ReportData;
}

/**
 * 탭 4: 본부 예상 반박 & 대응 스크립트
 * - 진단된 핵심 병목(예산/인력/시설/이용/거버넌스)에 맞춰
 *   대학본부가 제기할 예상 반박 5가지와 대응 멘트, 인용 법령·편람 근거 뱃지, [복사] 버튼 제공
 */
export const RebuttalScriptTab: React.FC<RebuttalScriptTabProps> = ({
  dataset,
  report,
}) => {
  const [openIds, setOpenIds] = useState<string[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // 대학·연도 변경 시 첫 번째 아코디언 자동 오픈
  useEffect(() => {
    if (report.rebuttals[0]) {
      setOpenIds([report.rebuttals[0].id]);
    }
  }, [dataset.id, report.year, report.rebuttals]);

  const toggleItem = (id: string) => {
    setOpenIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const expandAll = () => setOpenIds(report.rebuttals.map((r) => r.id));
  const collapseAll = () => setOpenIds([]);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      window.alert('클립보드 복사에 실패했습니다.');
    }
  };

  const meta = BOTTLENECK_META[dataset.primaryBottleneck];

  return (
    <div className="space-y-5">
      {/* 상단 전략 가이드 배너 */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-[#1E3A8A]" />
            <h2 className="text-base font-bold text-slate-900">
              [{meta.label}] 본부 예상 반박 5선 & 대응 스크립트
            </h2>
          </div>
          <p className="text-xs text-slate-500">
            핵심 설득 대상인 <strong className="text-slate-700">{meta.targetDepartment}</strong>가
            실제 심의·회의에서 제기할 예상 반박과, 법령·평가편람 근거를 결합한 ANT 프레임 전환 스크립트입니다.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={expandAll}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            모두 펼치기
          </button>
          <button
            type="button"
            onClick={collapseAll}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            모두 접기
          </button>
        </div>
      </div>

      {/* 아코디언 카드 목록 */}
      <div className="space-y-3">
        {report.rebuttals.slice(0, 5).map((item, idx) => {
          const isOpen = openIds.includes(item.id);
          const isCopied = copiedId === item.id;

          return (
            <div
              key={item.id}
              className={`overflow-hidden rounded-2xl border bg-white transition ${
                isOpen
                  ? 'border-[#1E3A8A]/40 shadow-sm'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              {/* 아코디언 헤더 */}
              <button
                type="button"
                onClick={() => toggleItem(item.id)}
                className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
              >
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-red-100 text-xs font-extrabold text-red-700">
                    Q{idx + 1}
                  </span>
                  <div>
                    <div className="text-[11px] font-semibold text-red-600">
                      대학본부 예상 반박
                    </div>
                    <h3 className="mt-0.5 text-sm font-bold text-slate-900 sm:text-base">
                      {item.objection}
                    </h3>
                  </div>
                </div>
                <span className="shrink-0 rounded-lg bg-slate-100 p-1.5 text-slate-500">
                  {isOpen ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </span>
              </button>

              {/* 아코디언 본문 */}
              {isOpen && (
                <div className="space-y-4 border-t border-slate-100 bg-slate-50/50 px-5 py-4">
                  {/* ANT 프레임 전환 전략 */}
                  <div className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 text-xs text-[#1E3A8A]">
                    <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-[#1E3A8A]" />
                    <div>
                      <span className="font-bold">ANT 프레임 전환 포인트: </span>
                      <span>{item.antReframing}</span>
                    </div>
                  </div>

                  {/* 실제 대응 멘트 */}
                  <div className="rounded-xl border border-slate-200 bg-white p-4">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                        <MessageSquareQuote className="h-4 w-4 text-emerald-600" />
                        <span>권장 대응 스크립트 (회의·결재 활용)</span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopy(
                            item.id,
                            `[예상 반박] ${item.objection}\n[대응 멘트] ${item.responseScript}\n[근거] ${item.legalBadges.join(', ')}`
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-[#1E3A8A] hover:text-white"
                      >
                        {isCopied ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-500" />
                            <span>복사됨</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>복사</span>
                          </>
                        )}
                      </button>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-800 sm:text-sm">
                      "{item.responseScript}"
                    </p>
                  </div>

                  {/* 인용 법령·평가편람 근거 뱃지 */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                      <Scale className="h-3.5 w-3.5" />
                      인용 근거:
                    </span>
                    {item.legalBadges.map((badge, bIdx) => (
                      <span
                        key={bIdx}
                        className="inline-flex items-center rounded-full border border-[#1E3A8A]/20 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#1E3A8A]"
                      >
                        {badge}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
