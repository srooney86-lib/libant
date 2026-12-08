import React from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  BarChart,
  Bar,
} from 'recharts';
import {
  TrendingUp,
  TrendingDown,
  Minus,
  CheckCircle2,
  AlertOctagon,
  Info,
} from 'lucide-react';
import { ReportData, UniversityDataset } from '../../types/libant';
import { BOTTLENECK_META } from '../../utils/antEngine';

interface TrendsComparisonTabProps {
  dataset: UniversityDataset;
  selectedYear: number;
}

/**
 * 탭 2: 연도별 추이 비교 (다년도 지원)
 * - reports: ReportData[] 배열을 기반으로 연도마다 지표 번호/배점이 바뀌더라도
 *   '지표명'과 '만점 대비 달성률(%)' 기준으로 자동 매칭합니다.
 * - 영역별 달성률(%) 추이 차트(Recharts) + 주요 지표 증감표(▲/▼ 배지)
 * - 직전 평가 대비 강화된 연결 vs 새롭게 발생한 단절 비교 요약 카드
 */
export const TrendsComparisonTab: React.FC<TrendsComparisonTabProps> = ({
  dataset,
  selectedYear,
}) => {
  const reports = [...dataset.reports].sort((a, b) => a.year - b.year);
  const currentIdx = Math.max(
    0,
    reports.findIndex((r) => r.year === selectedYear)
  );
  const currentReport: ReportData = reports[currentIdx] ?? reports[reports.length - 1];
  const previousReport: ReportData | null =
    currentIdx > 0 ? reports[currentIdx - 1] : null;

  // 1) 영역별 다년도 달성률(%) 차트 데이터 구성
  const domainNames = Array.from(
    new Set(reports.flatMap((r) => r.domains.map((d) => d.domainName)))
  );

  const lineChartData = reports.map((rep) => {
    const row: Record<string, string | number> = {
      yearLabel: `${rep.year}년`,
      종합달성률: rep.overallRate,
    };
    for (const domain of rep.domains) {
      row[domain.domainName] = domain.achievementRate;
    }
    return row;
  });

  // 단일 연도일 때 그룹 평균과 비교하는 막대 차트용 데이터
  const singleYearComparisonData = currentReport.domains.map((d) => ({
    domainName: d.domainName,
    본교달성률: d.achievementRate,
    그룹평균: d.groupAverageRate,
  }));

  // 2) 지표명 기준 다년도 자동 매칭 테이블 데이터 구성
  const allIndicatorNames = Array.from(
    new Set(reports.flatMap((r) => r.indicators.map((i) => i.indicatorName)))
  );

  const matchedRows = allIndicatorNames.map((name) => {
    const curr = currentReport.indicators.find((i) => i.indicatorName === name);
    const prev = previousReport?.indicators.find((i) => i.indicatorName === name);
    const diff =
      curr && prev
        ? Number((curr.achievementRate - prev.achievementRate).toFixed(1))
        : null;

    return {
      indicatorName: name,
      category: curr?.category ?? prev?.category ?? 'budget',
      prev,
      curr,
      diff,
    };
  });

  const lineColors = ['#1E3A8A', '#059669', '#DC2626', '#D97706', '#6366F1'];

  return (
    <div className="space-y-6">
      {/* 단일 연도 안내 배너 (수치 직접 입력 또는 1개 PDF 업로드 시) */}
      {reports.length === 1 && (
        <div className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-xs text-[#1E3A8A]">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <strong>현재 {currentReport.year}년 단일 연도 데이터가 로드되어 있습니다.</strong>{' '}
            상단 [PDF 업로드]에서 2020년·2023년 등 다년도 보고서를 함께 올리거나 데모 대학을 선택하면
            연도별 달성률 추이 및 증감 비교가 자동으로 활성화됩니다.
          </div>
        </div>
      )}

      {/* 상단: 영역별 달성률(%) 변화 추이 차트 */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {reports.length > 1
                ? `영역별 만점 대비 달성률(%) 다년도 추이 (${reports[0].year}년 ~ ${reports[reports.length - 1].year}년)`
                : `${currentReport.year}년 영역별 달성률(%) vs 동종 그룹 평균`}
            </h2>
            <p className="text-xs text-slate-500">
              연도별 평가편람 개편으로 배점이 달라져도 만점 대비 달성률(%)로 정규화하여 정확히 비교합니다.
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
            비교 대상: {reports.map((r) => `${r.year}년`).join(' → ')}
          </span>
        </div>

        <div className="h-[320px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            {reports.length > 1 ? (
              <LineChart
                data={lineChartData}
                margin={{ top: 10, right: 24, left: 0, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="yearLabel" tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis
                  domain={[30, 100]}
                  unit="%"
                  tick={{ fontSize: 12, fill: '#475569' }}
                />
                <Tooltip
                  formatter={(value: number) => [`${value}%`, '']}
                  contentStyle={{
                    borderRadius: '12px',
                    borderColor: '#CBD5E1',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                {domainNames.map((name, idx) => (
                  <Line
                    key={name}
                    type="monotone"
                    dataKey={name}
                    stroke={lineColors[idx % lineColors.length]}
                    strokeWidth={2.6}
                    dot={{ r: 5 }}
                    activeDot={{ r: 7 }}
                  />
                ))}
              </LineChart>
            ) : (
              <BarChart
                data={singleYearComparisonData}
                margin={{ top: 10, right: 24, left: 0, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="domainName" tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis
                  domain={[0, 100]}
                  unit="%"
                  tick={{ fontSize: 12, fill: '#475569' }}
                />
                <Tooltip
                  formatter={(value: number) => [`${value}%`, '']}
                  contentStyle={{
                    borderRadius: '12px',
                    borderColor: '#CBD5E1',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="본교달성률" fill="#1E3A8A" radius={[6, 6, 0, 0]} />
                <Bar dataKey="그룹평균" fill="#94A3B8" radius={[6, 6, 0, 0]} />
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      </div>

      {/* 중단: 직전 평가 대비 강화된 네트워크 연결 vs 새롭게 발생한 단절 */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-5 shadow-xs">
          <div className="mb-3 flex items-center gap-2 text-sm font-bold text-emerald-900">
            <CheckCircle2 className="h-5 w-5 text-[#059669]" />
            <span>
              {previousReport
                ? `직전 평가(${previousReport.year}년) 대비 강화된 네트워크 연결`
                : `${currentReport.year}년 네트워크 강점 연결`}
            </span>
          </div>
          <ul className="space-y-2 text-xs leading-relaxed text-emerald-950 sm:text-sm">
            {currentReport.strengthenedConnections.map((item, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2 rounded-lg bg-white/80 px-3 py-2 ring-1 ring-emerald-200/70"
              >
                <span className="mt-0.5 font-bold text-[#059669]">▲</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-2xl border border-red-200 bg-red-50/40 p-5 shadow-xs">
          <div className="mb-3 flex items-center gap-2 text-sm font-bold text-red-900">
            <AlertOctagon className="h-5 w-5 text-[#DC2626]" />
            <span>
              {previousReport
                ? `직전 평가(${previousReport.year}년) 대비 새롭게 발생한 단절 (악화 요인)`
                : `${currentReport.year}년 감지된 핵심 단절 요인`}
            </span>
          </div>
          <ul className="space-y-2 text-xs leading-relaxed text-red-950 sm:text-sm">
            {currentReport.newlyBrokenConnections.map((item, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2 rounded-lg bg-white/80 px-3 py-2 ring-1 ring-red-200/70"
              >
                <span className="mt-0.5 font-bold text-[#DC2626]">▼</span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* 하단: 지표명 자동 매칭 증감표 */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="border-b border-slate-100 px-5 py-4">
          <h3 className="text-base font-bold text-slate-900">
            주요 평가지표 연도별 자동 매칭 증감표
          </h3>
          <p className="text-xs text-slate-500">
            구편람·신편람 간 지표 번호나 만점 배점이 달라도 표준 지표명과 달성률(%) 기준으로 자동 대조합니다.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="px-4 py-3 font-semibold">영역</th>
                <th className="px-4 py-3 font-semibold">표준 지표명 (편람 코드 매칭)</th>
                {previousReport && (
                  <th className="px-4 py-3 font-semibold">
                    {previousReport.year}년 실적 (달성률)
                  </th>
                )}
                <th className="px-4 py-3 font-semibold">
                  {currentReport.year}년 실적 (달성률)
                </th>
                <th className="px-4 py-3 font-semibold">기준 / 그룹 평균</th>
                {previousReport && (
                  <th className="px-4 py-3 text-right font-semibold">달성률 증감</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {matchedRows.map((row) => (
                <tr key={row.indicatorName} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <span className="inline-block rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                      {BOTTLENECK_META[row.category].shortLabel}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">
                      {row.indicatorName}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {row.prev ? `${row.prev.originalCode} → ` : ''}
                      {row.curr?.originalCode ?? '-'}
                    </div>
                  </td>
                  {previousReport && (
                    <td className="px-4 py-3 text-slate-600">
                      {row.prev ? (
                        <div>
                          <span className="font-medium text-slate-800">
                            {row.prev.rawValue}
                          </span>
                          <span className="ml-1.5 text-xs text-slate-500">
                            ({row.prev.achievementRate}%)
                          </span>
                        </div>
                      ) : (
                        <span className="text-slate-400">해당 없음</span>
                      )}
                    </td>
                  )}
                  <td className="px-4 py-3">
                    {row.curr ? (
                      <div>
                        <span className="font-bold text-slate-900">
                          {row.curr.rawValue}
                        </span>
                        <span
                          className={`ml-1.5 rounded px-1.5 py-0.5 text-xs font-semibold ${
                            row.curr.achievementRate < 60
                              ? 'bg-red-100 text-red-700'
                              : row.curr.achievementRate < 75
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {row.curr.achievementRate}%
                        </span>
                      </div>
                    ) : (
                      <span className="text-slate-400">-</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {row.curr?.benchmark ?? row.prev?.benchmark ?? '-'}
                  </td>
                  {previousReport && (
                    <td className="px-4 py-3 text-right">
                      {row.diff === null ? (
                        <span className="text-slate-400">-</span>
                      ) : row.diff > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                          <TrendingUp className="h-3 w-3" />▲ +{row.diff}%p
                        </span>
                      ) : row.diff < 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-bold text-red-700">
                          <TrendingDown className="h-3 w-3" />▼ {row.diff}%p
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                          <Minus className="h-3 w-3" />
                          0.0%p
                        </span>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
