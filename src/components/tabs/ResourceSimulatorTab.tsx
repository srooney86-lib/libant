import React from 'react';
import {
  Coins,
  Users,
  BookOpenCheck,
  Building,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  FileText,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  ReportData,
  SimulationOutput,
  SimulatorConfig,
  SimulatorMode,
  UniversityDataset,
} from '../../types/libant';
import { BOTTLENECK_META } from '../../utils/antEngine';

interface ResourceSimulatorTabProps {
  dataset: UniversityDataset;
  report: ReportData;
  config: SimulatorConfig;
  output: SimulationOutput;
  onChangeConfig: (next: SimulatorConfig) => void;
  onJumpToReport: () => void;
}

const MODE_BUTTONS: Array<{
  mode: SimulatorMode;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    mode: 'budget',
    label: '예산 모드',
    desc: '자료구입비 증액 → 법령 2권·비율 예측',
    icon: Coins,
  },
  {
    mode: 'staff',
    label: '인력 모드',
    desc: '정규직 사서 충원 → 그룹 평균 도달 예측',
    icon: Users,
  },
  {
    mode: 'usage',
    label: '이용·서비스 모드',
    desc: '교육·e-Book·홍보 → 참가율·대출 예측',
    icon: BookOpenCheck,
  },
  {
    mode: 'facility',
    label: '시설 모드',
    desc: '3년 환경개선 투자 → 만족도 개선 예측',
    icon: Building,
  },
];

/**
 * 탭 5: 맞춤형 자원 투입 시뮬레이터 (동적 전환 + 수동 모드 선택)
 * - 진단된 핵심 병목 유형에 따라 자동 전환되며 사용자가 4개 모드를 자유롭게 전환 가능
 * - 설정한 목표치는 탭 3(1페이지 보고서)의 요청안에 실시간 연동됩니다.
 */
export const ResourceSimulatorTab: React.FC<ResourceSimulatorTabProps> = ({
  dataset,
  report,
  config,
  output,
  onChangeConfig,
  onJumpToReport,
}) => {
  const recommendedMode = BOTTLENECK_META[dataset.primaryBottleneck].defaultSimulatorMode;

  // 차트용 숫자 파싱 헬퍼
  const extractNum = (text: string): number => {
    const cleaned = text.replace(/,/g, '').match(/-?\d+(\.\d+)?/);
    return cleaned ? parseFloat(cleaned[0]) : 0;
  };

  // 현재 vs 예상 목표치 정규화 비교 차트 (첫 2개 핵심 정량 지표)
  const chartData = output.kpiComparisons.slice(0, 3).map((kpi) => {
    const currVal = extractNum(kpi.current);
    const projVal = extractNum(kpi.projected);
    // 서로 단위가 다른 지표를 보기 쉽게 현재=100 기준 지수로 표시
    const currIndex = currVal > 0 ? 100 : 0;
    const projIndex = currVal > 0 ? Number(((projVal / currVal) * 100).toFixed(1)) : 100;
    return {
      name: kpi.label.length > 12 ? `${kpi.label.slice(0, 11)}…` : kpi.label,
      현재지수: currIndex,
      투입후지수: projIndex,
    };
  });

  return (
    <div className="space-y-6">
      {/* 상단: 시뮬레이터 모드 선택 카드 4종 */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {MODE_BUTTONS.map((btn) => {
          const Icon = btn.icon;
          const isSelected = config.mode === btn.mode;
          const isRecommended = recommendedMode === btn.mode;
          return (
            <button
              key={btn.mode}
              type="button"
              onClick={() => onChangeConfig({ ...config, mode: btn.mode })}
              className={`relative flex flex-col items-start rounded-2xl border p-4 text-left transition ${
                isSelected
                  ? 'border-[#1E3A8A] bg-[#1E3A8A] text-white shadow-md'
                  : 'border-slate-200 bg-white text-slate-800 hover:border-[#1E3A8A]/40 hover:bg-slate-50'
              }`}
            >
              {isRecommended && (
                <span
                  className={`absolute top-3 right-3 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    isSelected
                      ? 'bg-emerald-400 text-slate-900'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  자동 추천
                </span>
              )}
              <Icon
                className={`mb-2 h-5 w-5 ${
                  isSelected ? 'text-emerald-300' : 'text-[#1E3A8A]'
                }`}
              />
              <div className="text-sm font-bold">{btn.label}</div>
              <div
                className={`mt-0.5 text-[11px] ${
                  isSelected ? 'text-blue-100' : 'text-slate-500'
                }`}
              >
                {btn.desc}
              </div>
            </button>
          );
        })}
      </div>

      {/* 메인 시뮬레이션 조작부 + 결과 패널 */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* 좌측: 슬라이더 조작 패널 */}
        <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-5">
          <div>
            <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-[#1E3A8A]">
              실시간 목표치 시뮬레이션
            </span>
            <h2 className="mt-2 text-base font-bold text-slate-900">
              {config.mode === 'budget' && '자료구입비 증액률 시뮬레이션'}
              {config.mode === 'staff' && '정규직 사서 충원 인원 시뮬레이션'}
              {config.mode === 'usage' && '이용교육·e-Book·홍보 강화 시뮬레이션'}
              {config.mode === 'facility' && '3개년 환경개선 추가 투자비 시뮬레이션'}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              슬라이더를 움직이면 예상 개선 지표가 즉시 재계산되며, 탭 3(1페이지 보고서)의
              요청안에 자동 반영됩니다.
            </p>
          </div>

          {/* 모드별 슬라이더 */}
          {config.mode === 'budget' && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="slider-budget"
                  className="text-xs font-bold text-slate-700"
                >
                  자료구입비 증액률 (%)
                </label>
                <span className="rounded-lg bg-[#1E3A8A] px-2.5 py-1 text-sm font-extrabold text-white">
                  +{config.budgetIncreasePercent}%
                </span>
              </div>
              <input
                id="slider-budget"
                type="range"
                min={5}
                max={80}
                step={5}
                value={config.budgetIncreasePercent}
                onChange={(e) =>
                  onChangeConfig({
                    ...config,
                    budgetIncreasePercent: Number(e.target.value),
                  })
                }
                className="w-full accent-[#1E3A8A]"
              />
              <div className="flex justify-between text-[11px] text-slate-400">
                <span>+5% (최소)</span>
                <span>+40% (권장)</span>
                <span>+80% (대폭 복원)</span>
              </div>
              <p className="text-[11px] text-slate-600">
                현재 자료구입비: <strong>{report.metrics.materialsBudget.toLocaleString()}백만원</strong> /
                재학생 {report.metrics.enrolledStudents.toLocaleString()}명 기준
              </p>
            </div>
          )}

          {config.mode === 'staff' && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="slider-staff"
                  className="text-xs font-bold text-slate-700"
                >
                  정규직 사서 충원 인원 (명)
                </label>
                <span className="rounded-lg bg-[#1E3A8A] px-2.5 py-1 text-sm font-extrabold text-white">
                  +{config.staffAdditions}명
                </span>
              </div>
              <input
                id="slider-staff"
                type="range"
                min={1}
                max={12}
                step={1}
                value={config.staffAdditions}
                onChange={(e) =>
                  onChangeConfig({
                    ...config,
                    staffAdditions: Number(e.target.value),
                  })
                }
                className="w-full accent-[#1E3A8A]"
              />
              <div className="flex justify-between text-[11px] text-slate-400">
                <span>+1명</span>
                <span>+6명</span>
                <span>+12명</span>
              </div>
              <p className="text-[11px] text-slate-600">
                현재 총 직원: <strong>{report.metrics.totalStaff}명</strong> (정규직 사서{' '}
                <strong>{report.metrics.fullTimeLibrarians}명</strong>)
              </p>
            </div>
          )}

          {config.mode === 'usage' && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="slider-usage"
                  className="text-xs font-bold text-slate-700"
                >
                  이용교육 확대 · e-Book · 홍보 강화 강도
                </label>
                <span className="rounded-lg bg-[#1E3A8A] px-2.5 py-1 text-sm font-extrabold text-white">
                  {config.usageProgramBoost}%
                </span>
              </div>
              <input
                id="slider-usage"
                type="range"
                min={10}
                max={100}
                step={10}
                value={config.usageProgramBoost}
                onChange={(e) =>
                  onChangeConfig({
                    ...config,
                    usageProgramBoost: Number(e.target.value),
                  })
                }
                className="w-full accent-[#1E3A8A]"
              />
              <div className="flex justify-between text-[11px] text-slate-400">
                <span>10% (홍보 보강)</span>
                <span>50% (교양 연계)</span>
                <span>100% (전면 혁신)</span>
              </div>
              <p className="text-[11px] text-slate-600">
                현재 교육 참가율 <strong>{report.metrics.educationParticipationRate}%</strong> ·
                1인당 대출 <strong>{report.metrics.loansPerStudent}권</strong>
              </p>
            </div>
          )}

          {config.mode === 'facility' && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="slider-facility"
                  className="text-xs font-bold text-slate-700"
                >
                  향후 3년 환경개선 추가 투자비 (백만원)
                </label>
                <span className="rounded-lg bg-[#1E3A8A] px-2.5 py-1 text-sm font-extrabold text-white">
                  +{config.facilityExtraInvestmentMillion.toLocaleString()}백만원
                </span>
              </div>
              <input
                id="slider-facility"
                type="range"
                min={100}
                max={1500}
                step={50}
                value={config.facilityExtraInvestmentMillion}
                onChange={(e) =>
                  onChangeConfig({
                    ...config,
                    facilityExtraInvestmentMillion: Number(e.target.value),
                  })
                }
                className="w-full accent-[#1E3A8A]"
              />
              <div className="flex justify-between text-[11px] text-slate-400">
                <span>1억 원</span>
                <span>7.5억 원</span>
                <span>15억 원</span>
              </div>
              <p className="text-[11px] text-slate-600">
                최근 3년 투자액: <strong>{report.metrics.facilityInvestment3Yr.toLocaleString()}백만원</strong> ·
                공간 만족도 <strong>{report.metrics.spaceSatisfactionScore}/5.0</strong>
              </p>
            </div>
          )}

          {/* 탭 3 보고서 실시간 연동 박스 */}
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
            <div className="text-xs font-bold text-emerald-900">
              1페이지 설득 보고서(탭 3) 실시간 연동 중
            </div>
            <p className="mt-1 text-xs leading-relaxed text-emerald-950">
              {output.requestSummary}
            </p>
            <button
              type="button"
              onClick={onJumpToReport}
              className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-500"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>반영된 1페이지 결재 보고서 확인하기</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* 우측: 시뮬레이션 결과 KPI 카드 + 차트 */}
        <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-7">
          <div className="rounded-xl bg-[#1E3A8A]/5 p-4">
            <div className="text-[11px] font-bold text-[#1E3A8A]">시뮬레이션 핵심 예측 결과</div>
            <p className="mt-1 text-sm font-bold text-slate-900">{output.headline}</p>
            <p className="mt-0.5 text-xs text-slate-600">{output.budgetRequiredText}</p>
          </div>

          {/* KPI Before -> After 카드 3종 */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {output.kpiComparisons.map((kpi) => (
              <div
                key={kpi.label}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/60 p-3.5"
              >
                <div className="text-xs font-semibold text-slate-600">{kpi.label}</div>
                <div className="mt-2 flex items-baseline gap-1.5">
                  <span className="text-xs text-slate-400 line-through">{kpi.current}</span>
                  <ArrowRight className="h-3 w-3 text-slate-400" />
                  <span className="text-base font-extrabold text-[#1E3A8A]">
                    {kpi.projected}
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px]">
                  <span className="text-slate-500">{kpi.benchmarkLabel}</span>
                  {kpi.targetStatus === 'met' ? (
                    <span className="inline-flex items-center gap-0.5 font-bold text-[#059669]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      충족
                    </span>
                  ) : kpi.targetStatus === 'gap' ? (
                    <span className="inline-flex items-center gap-0.5 font-bold text-[#D97706]">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      추가 필요
                    </span>
                  ) : (
                    <span className="font-bold text-blue-700">개선</span>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* 개선 지수 비교 막대 차트 */}
          <div>
            <div className="mb-2 text-xs font-bold text-slate-700">
              투입 전(100 기준) 대비 핵심 지표 개선 지수(%)
            </div>
            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartData}
                  margin={{ top: 10, right: 20, left: 0, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis unit="%" tick={{ fontSize: 11, fill: '#475569' }} />
                  <Tooltip
                    formatter={(val: number) => [`${val}%`, '']}
                    contentStyle={{
                      borderRadius: '10px',
                      borderColor: '#CBD5E1',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="현재지수" fill="#94A3B8" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="투입후지수" fill="#059669" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
