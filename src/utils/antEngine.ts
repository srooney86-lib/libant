import {
  AntEdge,
  AntNode,
  BlindSpotCard,
  BottleneckCategory,
  DomainAchievement,
  IndicatorScore,
  RawMetrics,
  RebuttalItem,
  ReportData,
  SimulationOutput,
  SimulatorConfig,
  SimulatorMode,
  UniversityDataset,
} from '../types/libant';

/** 병목 영역별 표시 메타데이터 및 본부 설득 대상 부서 매핑 */
export const BOTTLENECK_META: Record<
  BottleneckCategory,
  {
    label: string;
    shortLabel: string;
    targetDepartment: string;
    committeeTarget: string;
    badgeColor: string;
    defaultSimulatorMode: SimulatorMode;
    description: string;
  }
> = {
  budget: {
    label: '예산·자료구입비 취약형',
    shortLabel: '예산·자료구입비',
    targetDepartment: '기획처 / 예산팀 / 재무처',
    committeeTarget: '대학 등록금심의위원회·예산결산위원회',
    badgeColor: 'bg-red-50 text-red-700 border-red-200',
    defaultSimulatorMode: 'budget',
    description:
      '자료구입비 정체·축소로 법령 기준(연간 증가 책 수 2권) 미충족 및 신간·전자자원 부족이 이용 저조로 연쇄 전이되는 병목 유형',
  },
  staff: {
    label: '인력·전문성 취약형',
    shortLabel: '인력·전문성',
    targetDepartment: '교무처 / 인사팀 / 총무처',
    committeeTarget: '대학 정원조정위원회·교직원인사위원회',
    badgeColor: 'bg-amber-50 text-amber-800 border-amber-200',
    defaultSimulatorMode: 'staff',
    description:
      '정규직 사서 정원 동결 및 비정규직화로 인해 연구지원·교육 번역 역량이 소진되고 서비스 품질이 저하되는 병목 유형',
  },
  usage: {
    label: '이용·서비스 단절형',
    shortLabel: '이용·서비스',
    targetDepartment: '교무처 / 학생처 / 교육혁신원',
    committeeTarget: '학사운영위원회·교육과정위원회',
    badgeColor: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    defaultSimulatorMode: 'usage',
    description:
      '장서·전자자원은 확보되어 있으나 학부생·대학원생과의 접점(교육·홍보·교과연계)이 단절되어 대출·다운로드가 정체된 병목 유형',
  },
  facility: {
    label: '시설·공간 노후형',
    shortLabel: '시설·공간',
    targetDepartment: '시설처 / 캠퍼스관리처 / 기획처',
    committeeTarget: '캠퍼스 공간조정위원회·재정위원회',
    badgeColor: 'bg-orange-50 text-orange-800 border-orange-200',
    defaultSimulatorMode: 'facility',
    description:
      '학습·협업 공간 노후화 및 최근 3년간 환경개선 투자 부재로 학생의 물리적 도서관 체류가 소외되는 병목 유형',
  },
  governance: {
    label: '거버넌스·제도 취약형',
    shortLabel: '거버넌스·제도',
    targetDepartment: '기획조정실 / 총장실 / 교무처',
    committeeTarget: '교무위원회·대학평의원회',
    badgeColor: 'bg-slate-100 text-slate-800 border-slate-300',
    defaultSimulatorMode: 'budget',
    description:
      '도서관장의 교내 주요 의사결정 위원회 참여가 제한되거나 발전계획이 대학 중장기 계획과 연동되지 않은 병목 유형',
  },
};

/**
 * 영역별 달성률과 정량 지표를 종합하여 핵심 병목(1순위·2순위)을 동적으로 판별합니다.
 *
 * @param domains 영역별 달성률 배열
 * @param metrics 핵심 정량 지표
 * @returns 1순위 및 2순위 병목 카테고리
 */
export function detectBottlenecks(
  domains: DomainAchievement[],
  metrics: RawMetrics
): { primary: BottleneckCategory; secondary: BottleneckCategory } {
  const scores: Record<BottleneckCategory, number> = {
    budget: 100,
    staff: 100,
    usage: 100,
    facility: 100,
    governance: 100,
  };

  for (const domain of domains) {
    scores[domain.category] = domain.achievementRate;
  }

  // 법령 기준 미충족 등 핵심 위험 신호에 가중 패널티 부여
  if (metrics.annualAddedBooksPerStudent < 2.0) {
    scores.budget = Math.min(scores.budget, 62);
  }
  if (metrics.staffPer1000Students < 2.0 || metrics.fullTimeLibrarianRatio < 60) {
    scores.staff = Math.min(scores.staff, 64);
  }
  if (metrics.loansPerStudent < 5.0 || metrics.educationParticipationRate < 18) {
    scores.usage = Math.min(scores.usage, 66);
  }
  if (metrics.facilityInvestmentPerStudent < 35000 || metrics.spaceSatisfactionScore < 3.4) {
    scores.facility = Math.min(scores.facility, 68);
  }
  if (metrics.directorCommitteeCount <= 1) {
    scores.governance = Math.min(scores.governance, 65);
  }

  const sorted = (Object.entries(scores) as Array<[BottleneckCategory, number]>).sort(
    (a, b) => a[1] - b[1]
  );

  return {
    primary: sorted[0]?.[0] ?? 'budget',
    secondary: sorted[1]?.[0] ?? 'usage',
  };
}

/**
 * 병목 유형과 정량 지표를 바탕으로 시뮬레이터의 예상 개선 효과를 계산합니다.
 * 계산 결과는 탭 5(시뮬레이터)와 탭 3(1페이지 설득 보고서)에 실시간 연동됩니다.
 *
 * @param metrics 현재 선택된 연도의 정량 지표
 * @param config 사용자가 조작한 시뮬레이터 설정값
 * @returns 모드별 예상 결과 요약 및 KPI 비교 리스트
 */
export function computeSimulationOutput(
  metrics: RawMetrics,
  config: SimulatorConfig
): SimulationOutput {
  const safeStudents = Math.max(metrics.enrolledStudents, 1);
  const safeUnivBudget = Math.max(metrics.totalUniversityBudget, 1);

  if (config.mode === 'budget') {
    const multiplier = 1 + config.budgetIncreasePercent / 100;
    const projectedBudgetMillion = metrics.materialsBudget * multiplier;
    const addedBudgetMillion = projectedBudgetMillion - metrics.materialsBudget;
    const projectedPerStudent = Math.round(
      (projectedBudgetMillion * 1_000_000) / safeStudents
    );
    const projectedRatio = Number(
      ((projectedBudgetMillion / safeUnivBudget) * 100).toFixed(2)
    );
    // 자료구입비 증액분의 약 78%가 신규 도서/전자책 확충으로 전환된다고 가정 (실무 탄력성 계수)
    const projectedAddedBooks = Number(
      (metrics.annualAddedBooksPerStudent * (1 + (config.budgetIncreasePercent / 100) * 0.85)).toFixed(2)
    );
    const lawMet = projectedAddedBooks >= 2.0;

    return {
      mode: 'budget',
      headline: `자료구입비 ${config.budgetIncreasePercent}% 증액 시 연간 증가 책 수 ${projectedAddedBooks}권 달성 (${lawMet ? '법령 2권 기준 충족' : '법령 기준 접근 중'})`,
      requestSummary: `차년도 자료구입비 ${config.budgetIncreasePercent}% 증액(추가 소요 약 ${Math.round(addedBudgetMillion).toLocaleString()}백만원, 총 ${Math.round(projectedBudgetMillion).toLocaleString()}백만원 편성)`,
      budgetRequiredText: `추가 소요액 약 ${Math.round(addedBudgetMillion).toLocaleString()}백만원 / 년`,
      kpiComparisons: [
        {
          label: '재학생 1인당 자료구입비',
          current: `${metrics.materialsBudgetPerStudent.toLocaleString()}원`,
          projected: `${projectedPerStudent.toLocaleString()}원`,
          targetStatus: projectedPerStudent >= 110000 ? 'met' : 'improved',
          benchmarkLabel: '그룹 평균 약 110,000원',
        },
        {
          label: '대학 총결산 대비 비율',
          current: `${metrics.materialsBudgetRatio.toFixed(2)}%`,
          projected: `${projectedRatio.toFixed(2)}%`,
          targetStatus: projectedRatio >= 1.2 ? 'met' : 'improved',
          benchmarkLabel: '권장 기준 1.20% 이상',
        },
        {
          label: '재학생 1인당 연간 증가 책 수',
          current: `${metrics.annualAddedBooksPerStudent.toFixed(2)}권`,
          projected: `${projectedAddedBooks.toFixed(2)}권`,
          targetStatus: lawMet ? 'met' : 'gap',
          benchmarkLabel: '대학도서관진흥법 시행령 2.0권',
        },
      ],
    };
  }

  if (config.mode === 'staff') {
    const projectedTotalStaff = metrics.totalStaff + config.staffAdditions;
    const projectedFullTime = metrics.fullTimeLibrarians + config.staffAdditions;
    const projectedPer1000 = Number(((projectedTotalStaff / safeStudents) * 1000).toFixed(2));
    const projectedFullTimeRatio = Number(
      ((projectedFullTime / Math.max(projectedTotalStaff, 1)) * 100).toFixed(1)
    );
    const estimatedSalaryMillion = config.staffAdditions * 48; // 1인당 연간 인건비 추정 4,800만원
    const groupAvgReached = projectedPer1000 >= 2.2 && projectedFullTimeRatio >= 75;

    return {
      mode: 'staff',
      headline: `정규직 사서 ${config.staffAdditions}명 충원 시 1,000명당 직원 ${projectedPer1000}명 · 정규직 비율 ${projectedFullTimeRatio}%`,
      requestSummary: `정규직 사서 ${config.staffAdditions}명 단계적 충원(예상 인건비 연 약 ${estimatedSalaryMillion.toLocaleString()}백만원, 정원 배정 요청)`,
      budgetRequiredText: `정규직 TO ${config.staffAdditions}명 (연 약 ${estimatedSalaryMillion.toLocaleString()}백만원 추정)`,
      kpiComparisons: [
        {
          label: '재학생 1,000명당 직원 수',
          current: `${metrics.staffPer1000Students.toFixed(2)}명`,
          projected: `${projectedPer1000.toFixed(2)}명`,
          targetStatus: projectedPer1000 >= 2.2 ? 'met' : 'improved',
          benchmarkLabel: '그룹 평균 2.20명',
        },
        {
          label: '정규직 사서 비율',
          current: `${metrics.fullTimeLibrarianRatio.toFixed(1)}%`,
          projected: `${projectedFullTimeRatio.toFixed(1)}%`,
          targetStatus: projectedFullTimeRatio >= 75 ? 'met' : 'improved',
          benchmarkLabel: '그룹 평균 75.0%',
        },
        {
          label: '그룹 평균 도달 판정',
          current: metrics.staffPer1000Students >= 2.2 ? '충족' : '미달',
          projected: groupAvgReached ? '그룹 평균 도달' : '격차 축소',
          targetStatus: groupAvgReached ? 'met' : 'gap',
          benchmarkLabel: '인력 안정화 기준',
        },
      ],
    };
  }

  if (config.mode === 'usage') {
    const boost = config.usageProgramBoost / 100;
    const projectedEduRate = Number(
      Math.min(85, metrics.educationParticipationRate * (1 + boost * 0.9) + boost * 8).toFixed(1)
    );
    const projectedLoans = Number(
      (metrics.loansPerStudent * (1 + boost * 0.55) + boost * 1.1).toFixed(2)
    );
    const projectedDownloads = Number(
      (metrics.fullTextDownloadsPerStudent * (1 + boost * 0.65) + boost * 6).toFixed(1)
    );
    const programBudgetMillion = Math.round(15 + boost * 45);

    return {
      mode: 'usage',
      headline: `이용교육·e-Book·홍보 ${config.usageProgramBoost}% 강화 시 교육 참가율 ${projectedEduRate}% · 원문 다운로드 ${projectedDownloads}건 예상`,
      requestSummary: `교과연계 정보활용교육 확대 및 e-Book·연구지원 홍보 패키지 추진(운영비 약 ${programBudgetMillion}백만원 및 학사 연동 협조)`,
      budgetRequiredText: `프로그램 운영·e-Book 확충 약 ${programBudgetMillion}백만원 / 년`,
      kpiComparisons: [
        {
          label: '이용자 교육 참가율',
          current: `${metrics.educationParticipationRate.toFixed(1)}%`,
          projected: `${projectedEduRate.toFixed(1)}%`,
          targetStatus: projectedEduRate >= 35 ? 'met' : 'improved',
          benchmarkLabel: '우수 기준 35.0% 이상',
        },
        {
          label: '재학생 1인당 대출 책 수',
          current: `${metrics.loansPerStudent.toFixed(2)}권`,
          projected: `${projectedLoans.toFixed(2)}권`,
          targetStatus: projectedLoans >= 7.0 ? 'met' : 'improved',
          benchmarkLabel: '그룹 평균 7.0권',
        },
        {
          label: '재학생 1인당 원문 다운로드',
          current: `${metrics.fullTextDownloadsPerStudent.toFixed(1)}건`,
          projected: `${projectedDownloads.toFixed(1)}건`,
          targetStatus: projectedDownloads >= 45 ? 'met' : 'improved',
          benchmarkLabel: '그룹 평균 45.0건',
        },
      ],
    };
  }

  // 시설·공간 모드
  const projectedFacility3Yr =
    metrics.facilityInvestment3Yr + config.facilityExtraInvestmentMillion;
  const projectedPerStudent = Math.round(
    (projectedFacility3Yr * 1_000_000) / safeStudents
  );
  const satisfactionGain = Math.min(
    1.2,
    (config.facilityExtraInvestmentMillion / Math.max(safeStudents * 0.05, 100)) * 0.35
  );
  const projectedSatisfaction = Number(
    Math.min(4.8, metrics.spaceSatisfactionScore + satisfactionGain).toFixed(2)
  );

  return {
    mode: 'facility',
    headline: `향후 3년 환경개선 ${config.facilityExtraInvestmentMillion.toLocaleString()}백만원 추가 투자 시 1인당 ${projectedPerStudent.toLocaleString()}원 · 공간 만족도 ${projectedSatisfaction}점 목표`,
    requestSummary: `노후 열람실·협업 학습공간 리모델링 3개년 환경개선 예산 ${config.facilityExtraInvestmentMillion.toLocaleString()}백만원 편성`,
    budgetRequiredText: `3개년 시설 투자 추가 ${config.facilityExtraInvestmentMillion.toLocaleString()}백만원`,
    kpiComparisons: [
      {
        label: '3년간 1인당 환경개선 투자비',
        current: `${metrics.facilityInvestmentPerStudent.toLocaleString()}원`,
        projected: `${projectedPerStudent.toLocaleString()}원`,
        targetStatus: projectedPerStudent >= 60000 ? 'met' : 'improved',
        benchmarkLabel: '그룹 평균 60,000원',
      },
      {
        label: '공간·시설 이용 만족도',
        current: `${metrics.spaceSatisfactionScore.toFixed(2)} / 5.0`,
        projected: `${projectedSatisfaction.toFixed(2)} / 5.0`,
        targetStatus: projectedSatisfaction >= 4.0 ? 'met' : 'improved',
        benchmarkLabel: '목표 기준 4.00점 이상',
      },
      {
        label: '3개년 누적 환경개선 투자액',
        current: `${metrics.facilityInvestment3Yr.toLocaleString()}백만원`,
        projected: `${projectedFacility3Yr.toLocaleString()}백만원`,
        targetStatus: projectedFacility3Yr >= 500 ? 'met' : 'improved',
        benchmarkLabel: '중규모 대학 적정 투자선',
      },
    ],
  };
}

/**
 * 현재 대학 데이터와 시뮬레이터 설정을 결합하여 맞춤형 1페이지 설득 보고서 초안을 생성합니다.
 * - formal: 본부 결재용 격식체 1페이지 보고서
 * - speech: 위원회 구두 보고용 3분 스피치
 */
export function generatePersuasionReport(
  dataset: UniversityDataset,
  currentReport: ReportData,
  previousReport: ReportData | null,
  simulation: SimulationOutput,
  format: 'formal' | 'speech'
): {
  title: string;
  recipient: string;
  section1Title: string;
  section1Body: string;
  section2Title: string;
  section2Body: string;
  section3Title: string;
  section3Body: string;
  closingNote: string;
} {
  const meta = BOTTLENECK_META[dataset.primaryBottleneck];
  const scoreDiff = previousReport
    ? Number((currentReport.overallRate - previousReport.overallRate).toFixed(1))
    : null;
  const trendPhrase =
    scoreDiff === null
      ? `${currentReport.year}년 자체진단 종합 달성률은 ${currentReport.overallRate.toFixed(1)}%입니다.`
      : `직전(${previousReport?.year}년) 대비 종합 달성률은 ${scoreDiff >= 0 ? `+${scoreDiff}%p` : `${scoreDiff}%p`} 변동(${previousReport?.overallRate.toFixed(1)}% → ${currentReport.overallRate.toFixed(1)}%)되었으나, 핵심 병목 영역의 구조적 단절이 누적되고 있습니다.`;

  const topBlindSpot = currentReport.blindSpots[0];

  if (format === 'speech') {
    return {
      title: `[3분 구두 보고] ${dataset.universityName} ${currentReport.year}년 평가 진단 및 ${meta.shortLabel} 혁신 요청`,
      recipient: `${meta.committeeTarget} 위원 여러분`,
      section1Title: '1. 지금 움직이지 않으면 직면할 인증·법령 리스크 (60초)',
      section1Body:
        `안녕하십니까. 도서관장입니다. ${trendPhrase} ` +
        `특히 대학기관평가인증과 대학도서관진흥법 기준에서 우리 대학의 가장 취약한 고리는 '${meta.label}'입니다. ` +
        `현재 1인당 연간 증가 책 수는 ${currentReport.metrics.annualAddedBooksPerStudent.toFixed(2)}권(법령 기준 2.0권), ` +
        `1,000명당 직원 수는 ${currentReport.metrics.staffPer1000Students.toFixed(2)}명, ` +
        `1인당 대출은 ${currentReport.metrics.loansPerStudent.toFixed(2)}권 수준입니다. ` +
        `이는 단순한 도서관 내부 지표 하락이 아니라 대학 전체의 평가 인증과 학부·대학원 연구 경쟁력 약화로 직결되는 위험 신호입니다.`,
      section2Title: '2. 도서관이 먼저 실행한 내부 혁신과 구조적 한계 (60초)',
      section2Body:
        `도서관은 본부에 지원만 요청하기에 앞서 내부 자원을 최대한 재배치해 왔습니다. ` +
        `연간 ${currentReport.metrics.educationSessionsPerYear}회의 이용자 교육을 운영하고 있으며, Rinfo 통계 관리와 기존 장서 큐레이션을 고도화했습니다. ` +
        `그러나 행위자-네트워크 진단 결과 "${topBlindSpot?.title ?? '핵심 자원 투입과 이용 성과 간의 구조적 단절'}" 문제가 확인되었습니다. ` +
        `즉, 사서 개인의 헌신만으로는 넘을 수 없는 구조적 병목에 도달한 상태입니다.`,
      section3Title: '3. 시뮬레이션 기반 맞춤형 자원 투입 요청안 (60초)',
      section3Body:
        `이에 시뮬레이션으로 검증된 최소한의 핵심 투입안을 건의드립니다. ` +
        `요청 사항은 "${simulation.requestSummary}"입니다. ` +
        `이 투자가 반영되면 ${simulation.headline} 효과가 기대됩니다. ` +
        `단발성 비용이 아니라 차기 대학기관평가인증 방어와 재학생 학습만족도 제고를 위한 가장 효율적인 전략 투자임을 말씀드리며, 위원님들의 적극적인 심의를 부탁드립니다.`,
      closingNote: `※ 예상 소요: ${simulation.budgetRequiredText} | 핵심 협의 부서: ${meta.targetDepartment}`,
    };
  }

  return {
    title: `${dataset.universityName} ${currentReport.year}년 대학도서관 평가 진단 및 ${meta.shortLabel} 개선 요청(안)`,
    recipient: `${meta.targetDepartment} (경유: ${meta.committeeTarget})`,
    section1Title: '1. 대학기관평가인증·법령 리스크 및 연도별 평가 추이',
    section1Body:
      `• 평가 추이 요약: ${trendPhrase}\n` +
      `• 핵심 병목 진단: ANT(행위자-네트워크) 분석 결과 본교 도서관의 1순위 병목은 '${meta.label}'으로 판별됨.\n` +
      `• 법령·인증 위험 요인: 재학생 1인당 연간 증가 책 수 ${currentReport.metrics.annualAddedBooksPerStudent.toFixed(2)}권(대학도서관진흥법 시행령 기준 2.0권), ` +
      `1인당 자료구입비 ${currentReport.metrics.materialsBudgetPerStudent.toLocaleString()}원(총결산 대비 ${currentReport.metrics.materialsBudgetRatio.toFixed(2)}%), ` +
      `재학생 1,000명당 직원 수 ${currentReport.metrics.staffPer1000Students.toFixed(2)}명(정규직 비율 ${currentReport.metrics.fullTimeLibrarianRatio.toFixed(1)}%).\n` +
      `• 방치 시 영향: 차기 대학기관평가인증(교육여건·도서관 영역) 및 대학도서관 평가에서 연쇄 감점이 우려됨.`,
    section2Title: '2. 도서관 내부 자구 노력 입증 및 구조적 사각지대',
    section2Body:
      `• 내부 운영 효율화 실적: 연간 ${currentReport.metrics.educationSessionsPerYear}회 이용자 교육 시행, 관장의 교내 주요 위원회(${currentReport.metrics.directorCommitteeCount}개) 참여를 통한 정책 연계, 전자자원 이용 통계(Rinfo) 상시 모니터링 등 가용 범위 내 자구 노력을 지속 수행 중임.\n` +
      `• 보고서 사각지대 진단: "${topBlindSpot?.title ?? '내부 노력 대비 자원·이용 단절'}" — ${topBlindSpot?.structuralContradiction ?? '내부 인력의 운영 효율화만으로는 외부 자원 투입 부재로 인한 네트워크 단절을 해소하기 어려움.'}\n` +
      `• 결론: 운영 개선만으로는 한계에 봉착하였으며, 핵심 병목 지점에 대한 본부 차원의 핀셋 자원 투입이 필수적임.`,
    section3Title: '3. 시뮬레이터 기반 맞춤형 자원 투입 요청안 및 기대 효과',
    section3Body:
      `• 핵심 요청안: ${simulation.requestSummary}\n` +
      `• 소요 자원 추정: ${simulation.budgetRequiredText}\n` +
      `• 정량적 기대 효과: ${simulation.headline}\n` +
      simulation.kpiComparisons
        .map(
          (kpi) =>
            `  - ${kpi.label}: 현재 ${kpi.current} → 개선 목표 ${kpi.projected} (${kpi.benchmarkLabel})`
        )
        .join('\n'),
    closingNote:
      `붙임: 1. ${currentReport.year}년 ANT 행위자-네트워크 단절 및 사각지대 진단표 1부. 2. 연도별 평가 지표 달성률 추이표 1부. 끝.`,
  };
}

/**
 * 수동 수치 입력 또는 부분적인 PDF 데이터로부터 완전한 단일 연도 ReportData를 자동 합성합니다.
 * 이를 통해 사용자가 PDF나 API 키 없이 숫자를 직접 입력해도 5개 탭이 즉시 동적으로 동작합니다.
 */
export function buildReportFromMetrics(params: {
  year: number;
  metrics: RawMetrics;
  universityName: string;
}): ReportData {
  const { year, metrics } = params;

  const budgetRate = Math.min(
    100,
    Math.round(
      ((metrics.annualAddedBooksPerStudent / 2.2) * 50 +
        (metrics.materialsBudgetPerStudent / 120000) * 50)
    )
  );
  const staffRate = Math.min(
    100,
    Math.round(
      (metrics.staffPer1000Students / 2.5) * 55 +
        (metrics.fullTimeLibrarianRatio / 85) * 45
    )
  );
  const usageRate = Math.min(
    100,
    Math.round(
      (metrics.loansPerStudent / 8.5) * 40 +
        (metrics.educationParticipationRate / 40) * 30 +
        (metrics.fullTextDownloadsPerStudent / 55) * 30
    )
  );
  const facilityRate = Math.min(
    100,
    Math.round(
      (metrics.facilityInvestmentPerStudent / 70000) * 50 +
        (metrics.spaceSatisfactionScore / 4.5) * 50
    )
  );
  const govRate = Math.min(100, Math.round(55 + metrics.directorCommitteeCount * 9));

  const domains: DomainAchievement[] = [
    { category: 'governance', domainName: '거버넌스·제도', achievementRate: govRate, groupAverageRate: 78 },
    { category: 'budget', domainName: '예산·자료구입비', achievementRate: budgetRate, groupAverageRate: 74 },
    { category: 'staff', domainName: '인력·전문성', achievementRate: staffRate, groupAverageRate: 75 },
    { category: 'usage', domainName: '이용·서비스', achievementRate: usageRate, groupAverageRate: 72 },
    { category: 'facility', domainName: '시설·공간', achievementRate: facilityRate, groupAverageRate: 76 },
  ];

  const overallRate = Number(
    (domains.reduce((acc, d) => acc + d.achievementRate, 0) / domains.length).toFixed(1)
  );
  const { primary } = detectBottlenecks(domains, metrics);

  const indicators: IndicatorScore[] = [
    {
      indicatorName: '재학생 1인당 자료구입비',
      originalCode: 'Ⅱ-1',
      category: 'budget',
      earnedScore: Number(((budgetRate / 100) * 15).toFixed(1)),
      maxScore: 15,
      achievementRate: budgetRate,
      rawValue: `${metrics.materialsBudgetPerStudent.toLocaleString()}원`,
      benchmark: '그룹 평균 110,000원',
    },
    {
      indicatorName: '재학생 1인당 연간 증가 책 수',
      originalCode: 'Ⅱ-2',
      category: 'budget',
      earnedScore: Number((Math.min(1, metrics.annualAddedBooksPerStudent / 2.0) * 15).toFixed(1)),
      maxScore: 15,
      achievementRate: Math.min(100, Math.round((metrics.annualAddedBooksPerStudent / 2.0) * 100)),
      rawValue: `${metrics.annualAddedBooksPerStudent.toFixed(2)}권`,
      benchmark: '법령 기준 2.00권',
    },
    {
      indicatorName: '재학생 1,000명당 직원 수',
      originalCode: 'Ⅰ-3',
      category: 'staff',
      earnedScore: Number(((staffRate / 100) * 12).toFixed(1)),
      maxScore: 12,
      achievementRate: staffRate,
      rawValue: `${metrics.staffPer1000Students.toFixed(2)}명`,
      benchmark: '그룹 평균 2.20명',
    },
    {
      indicatorName: '정규직 사서 비율',
      originalCode: 'Ⅰ-4',
      category: 'staff',
      earnedScore: Number((Math.min(1, metrics.fullTimeLibrarianRatio / 80) * 10).toFixed(1)),
      maxScore: 10,
      achievementRate: Math.min(100, Math.round((metrics.fullTimeLibrarianRatio / 80) * 100)),
      rawValue: `${metrics.fullTimeLibrarianRatio.toFixed(1)}%`,
      benchmark: '그룹 평균 75.0%',
    },
    {
      indicatorName: '재학생 1인당 대출 책 수',
      originalCode: 'Ⅲ-1',
      category: 'usage',
      earnedScore: Number((Math.min(1, metrics.loansPerStudent / 7.5) * 12).toFixed(1)),
      maxScore: 12,
      achievementRate: Math.min(100, Math.round((metrics.loansPerStudent / 7.5) * 100)),
      rawValue: `${metrics.loansPerStudent.toFixed(2)}권`,
      benchmark: '그룹 평균 7.00권',
    },
    {
      indicatorName: '이용자 교육 참가율',
      originalCode: 'Ⅲ-2',
      category: 'usage',
      earnedScore: Number((Math.min(1, metrics.educationParticipationRate / 35) * 10).toFixed(1)),
      maxScore: 10,
      achievementRate: Math.min(100, Math.round((metrics.educationParticipationRate / 35) * 100)),
      rawValue: `${metrics.educationParticipationRate.toFixed(1)}%`,
      benchmark: '우수 기준 35.0%',
    },
    {
      indicatorName: '1인당 최근 3년 환경개선 투자비',
      originalCode: 'Ⅳ-1',
      category: 'facility',
      earnedScore: Number(((facilityRate / 100) * 12).toFixed(1)),
      maxScore: 12,
      achievementRate: facilityRate,
      rawValue: `${metrics.facilityInvestmentPerStudent.toLocaleString()}원`,
      benchmark: '그룹 평균 60,000원',
    },
    {
      indicatorName: '관장 주요 위원회 참여 및 거버넌스',
      originalCode: 'Ⅰ-1',
      category: 'governance',
      earnedScore: Number(((govRate / 100) * 14).toFixed(1)),
      maxScore: 14,
      achievementRate: govRate,
      rawValue: `${metrics.directorCommitteeCount}개 위원회`,
      benchmark: '권장 3개 이상',
    },
  ];

  const antNodes: AntNode[] = [
    {
      id: 'hq',
      label: '대학본부',
      subLabel: '기획·예산·인사',
      actorType: 'human',
      status: primary === 'budget' || primary === 'staff' ? 'warning' : 'active',
      x: 115,
      y: 95,
      antInterpretation:
        '대학본부는 예산과 정원이라는 핵심 자원을 통제하는 거시 행위자입니다. 도서관의 평가 지표를 단순 비용이 아닌 대학기관평가인증 리스크로 번역해 연결해야 합니다.',
      blindSpotQuestions: [
        '본부 예산 심의 과정에서 대학도서관진흥법의 법령 미충족 리스크가 정식 안건으로 다뤄졌는가?',
        '등록금 동결 기조 속에서도 우선 배정되는 대학 핵심 사업과 도서관 계획이 연결되어 있는가?',
      ],
      relatedMetricSummary: `총결산 대비 자료구입비 ${metrics.materialsBudgetRatio.toFixed(2)}%`,
    },
    {
      id: 'director',
      label: '도서관장',
      subLabel: `주요 위원회 ${metrics.directorCommitteeCount}개`,
      actorType: 'human',
      status: metrics.directorCommitteeCount <= 1 ? 'marginalized' : 'active',
      x: 315,
      y: 95,
      antInterpretation:
        '도서관장은 대학본부와 도서관 내부 행위자를 잇는 핵심 번역자(Translator)입니다. 위원회 참여 자체가 자원 확보로 이어지지 않는다면 의제 번역 경로를 점검해야 합니다.',
      blindSpotQuestions: [
        '관장의 위원회 참여가 형식적 배석에 그치고 있지는 않은가?',
        '도서관 현안이 교무위원회나 재정위원회에서 구체적 숫자로 제안되고 있는가?',
      ],
      relatedMetricSummary: `위원회 참여 ${metrics.directorCommitteeCount}개`,
    },
    {
      id: 'librarian',
      label: '사서',
      subLabel: `정규직 ${metrics.fullTimeLibrarianRatio.toFixed(0)}%`,
      actorType: 'human',
      status: primary === 'staff' ? 'warning' : 'active',
      x: 315,
      y: 265,
      antInterpretation:
        '사서는 장서·DB·공간을 학생의 학습과 연구 성과로 번역하는 핵심 현장 행위자입니다. 정원 부족이나 비정규직화가 심화되면 교육과 큐레이션 번역이 중단됩니다.',
      blindSpotQuestions: [
        '행정·시설 관리 등 비전문 업무가 사서의 연구지원 및 교육 시간을 잠식하고 있지 않은가?',
        '전공별 주제담당사서 제도가 실질적으로 작동하고 있는가?',
      ],
      relatedMetricSummary: `1,000명당 ${metrics.staffPer1000Students.toFixed(2)}명`,
    },
    {
      id: 'opp',
      label: '평가지표 / OPP',
      subLabel: `종합 ${overallRate}%`,
      actorType: 'nonhuman',
      status: 'active',
      x: 525,
      y: 95,
      antInterpretation:
        '대학도서관 평가지표는 모든 행위자가 반드시 통과해야 하는 의무통과점(OPP, Obligatory Passage Point)으로 작동합니다. 점수의 높고 낮음 뒤에 숨은 인과 단절을 읽어야 합니다.',
      blindSpotQuestions: [
        '지표 점수를 맞추기 위한 단기적 수치 관리가 실제 이용자 경험과 괴리되어 있지 않은가?',
      ],
      relatedMetricSummary: `종합 달성률 ${overallRate}%`,
    },
    {
      id: 'rinfo',
      label: 'Rinfo / 법령',
      subLabel: '진흥법·인증기준',
      actorType: 'nonhuman',
      status: metrics.annualAddedBooksPerStudent < 2.0 ? 'warning' : 'active',
      x: 760,
      y: 95,
      antInterpretation:
        '대학도서관진흥법(연간 1인당 2권 등)과 Rinfo 통계는 도서관이 본부를 설득할 때 동원할 수 있는 강력한 외부 비인간 동맹(Ally)입니다.',
      blindSpotQuestions: [
        'Rinfo의 동종 그룹 비교 데이터를 본부 보고 시 시각화하여 제시하고 있는가?',
      ],
      relatedMetricSummary: `연간 증가 ${metrics.annualAddedBooksPerStudent.toFixed(2)}권/인`,
    },
    {
      id: 'budget',
      label: '자료구입비',
      subLabel: `${metrics.materialsBudgetPerStudent.toLocaleString()}원/인`,
      actorType: 'nonhuman',
      status: primary === 'budget' ? 'warning' : 'active',
      x: 115,
      y: 265,
      antInterpretation:
        '자료구입비는 대학본부의 의사결정이 장서와 전자자원으로 물질화되는 통로입니다. 환율 상승과 구독료 인상을 감안하면 동결은 곧 실질 삭감입니다.',
      blindSpotQuestions: [
        '해외 학술 DB 구독료 인상분이 단행본 신간 예산을 잠식하고 있지 않은가?',
      ],
      relatedMetricSummary: `연 ${metrics.materialsBudget.toLocaleString()}백만원`,
    },
    {
      id: 'collection',
      label: '장서 · 전자자원',
      subLabel: `증가 ${metrics.annualAddedBooksPerStudent.toFixed(2)}권/인`,
      actorType: 'nonhuman',
      status: metrics.annualAddedBooksPerStudent < 2.0 ? 'warning' : 'active',
      x: 525,
      y: 265,
      antInterpretation:
        '장서와 전자자원은 학생·연구자를 도서관 네트워크로 끌어들이는 핵심 유인 장치(Enrolment Device)입니다. 최신성이 떨어지면 이용자가 이탈합니다.',
      blindSpotQuestions: [
        '학생들이 실제 필요로 하는 최신 전공서·전자책 희망도서 반영 속도는 충분한가?',
      ],
      relatedMetricSummary: `원문 다운로드 ${metrics.fullTextDownloadsPerStudent.toFixed(1)}건/인`,
    },
    {
      id: 'space',
      label: '공간 · 시설',
      subLabel: `만족도 ${metrics.spaceSatisfactionScore.toFixed(1)}/5.0`,
      actorType: 'nonhuman',
      status: primary === 'facility' ? 'marginalized' : 'active',
      x: 315,
      y: 430,
      antInterpretation:
        '물리적 공간은 학생을 도서관으로 불러들이는 1차 접점입니다. 노후화된 열람실 중심 구조는 협업과 디지털 학습을 원하는 최근 학생 행위자를 소외시킵니다.',
      blindSpotQuestions: [
        '시험 기간 외 평시 좌석 점유율과 그룹스터디룸 예약 경쟁률은 어떠한가?',
      ],
      relatedMetricSummary: `3년 투자 ${metrics.facilityInvestmentPerStudent.toLocaleString()}원/인`,
    },
    {
      id: 'undergrad',
      label: '학부생',
      subLabel: `대출 ${metrics.loansPerStudent.toFixed(1)}권/인`,
      actorType: 'human',
      status: primary === 'usage' || metrics.loansPerStudent < 5.0 ? 'marginalized' : 'active',
      x: 760,
      y: 265,
      antInterpretation:
        '학부생은 도서관 네트워크의 최대 인간 행위자입니다. 교육 참가율이나 대출이 낮다면 도서관이 학부생의 일상적 학습 동선에서 소외되었음을 뜻합니다.',
      blindSpotQuestions: [
        '1학년 필수 교양이나 비교과 마일리지와 도서관 이용 교육이 연계되어 있는가?',
      ],
      relatedMetricSummary: `교육 참가율 ${metrics.educationParticipationRate.toFixed(1)}%`,
    },
    {
      id: 'grad',
      label: '대학원생·연구자',
      subLabel: `다운로드 ${metrics.fullTextDownloadsPerStudent.toFixed(0)}건`,
      actorType: 'human',
      status: metrics.fullTextDownloadsPerStudent < 35 ? 'marginalized' : 'active',
      x: 760,
      y: 430,
      antInterpretation:
        '대학원생과 교수는 고부가가치 전자저널과 연구지원 서비스의 핵심 수요자입니다. 이들과의 연결이 약화되면 대학 전체의 논문 성과에도 영향을 미칩니다.',
      blindSpotQuestions: [
        '학과별 연구지원 세미나 및 논문 작성 도구 교육이 정기적으로 열리고 있는가?',
      ],
      relatedMetricSummary: `원문 다운로드 ${metrics.fullTextDownloadsPerStudent.toFixed(1)}건/인`,
    },
  ];

  const antEdges: AntEdge[] = [
    {
      id: 'e-hq-budget',
      source: 'hq',
      target: 'budget',
      status: primary === 'budget' ? 'broken' : 'strong',
      label: primary === 'budget' ? '예산 배정 단절' : '예산 배정',
      antInterpretation:
        primary === 'budget'
          ? '대학본부의 예산 통제가 자료구입비 동결/축소로 이어져 네트워크의 첫 번째 자원 유입구가 막혀 있습니다.'
          : '대학본부로부터 자료구입비 배정이 비교적 안정적으로 유지되고 있습니다.',
      blindSpotQuestions: [
        '최근 3년간 환율·구독료 물가상승률이 예산 편성에 반영되었는가?',
      ],
      persuasionPoint: '법령 기준(연간 2권) 미충족 시 대학기관평가인증 감점 리스크 강조',
    },
    {
      id: 'e-hq-director',
      source: 'hq',
      target: 'director',
      status: metrics.directorCommitteeCount <= 1 ? 'broken' : 'strong',
      label: metrics.directorCommitteeCount <= 1 ? '의사결정 배제' : '위원회 참여',
      antInterpretation:
        metrics.directorCommitteeCount <= 1
          ? '도서관장이 교내 핵심 위원회에 참여하지 못해 도서관 현안이 본부 의사결정에 번역되지 못하고 있습니다.'
          : '도서관장이 주요 위원회에 참여하고 있으나, 실질적 자원 배분으로 이어지는지 점검이 필요합니다.',
      blindSpotQuestions: ['위원회 내 도서관 안건 발의 횟수는 연 몇 회인가?'],
      persuasionPoint: '도서관장의 정례 위원회 참여 및 중장기 발전계획 연동 제도화',
    },
    {
      id: 'e-director-librarian',
      source: 'director',
      target: 'librarian',
      status: primary === 'staff' ? 'broken' : 'strong',
      label: primary === 'staff' ? '인력 충원 단절' : '조직 리더십',
      antInterpretation:
        primary === 'staff'
          ? '정규직 사서 충원이 막혀 조직 내부의 전문 서비스 수행 역량이 임계치에 도달했습니다.'
          : '도서관장과 사서 조직 간의 내부 협력 구조는 안정적으로 작동하고 있습니다.',
      blindSpotQuestions: ['사서 1인당 담당 업무 과부하 지표를 측정하고 있는가?'],
      persuasionPoint: '정규직 사서 정원 확충을 통한 연구·학습 지원 고도화',
    },
    {
      id: 'e-budget-collection',
      source: 'budget',
      target: 'collection',
      status: metrics.annualAddedBooksPerStudent < 2.0 ? 'broken' : 'strong',
      label: metrics.annualAddedBooksPerStudent < 2.0 ? '법령 2권 미달' : '장서 확충',
      antInterpretation:
        metrics.annualAddedBooksPerStudent < 2.0
          ? '자료구입비 부족으로 1인당 연간 증가 책 수가 법령 기준(2.0권)에 미달하는 심각한 번역 실패가 발생했습니다.'
          : '자료구입비가 장서 및 전자자원 확충으로 정상 전환되고 있습니다.',
      blindSpotQuestions: ['단행본 대비 전자저널 지출 비중이 80%를 초과하지 않았는가?'],
      persuasionPoint: '대학도서관진흥법 시행령 제4조 기준 충족을 위한 최소 증액분 산출',
    },
    {
      id: 'e-librarian-undergrad',
      source: 'librarian',
      target: 'undergrad',
      status: primary === 'usage' || metrics.educationParticipationRate < 22 ? 'broken' : 'strong',
      label: primary === 'usage' ? '교육·접점 단절' : '이용교육 번역',
      antInterpretation:
        primary === 'usage' || metrics.educationParticipationRate < 22
          ? '사서가 준비한 교육과 서비스가 학부생의 관심과 학사 일정으로 번역되지 못해 참여율이 저조합니다.'
          : '사서와 학부생 간의 교육·서비스 접점이 원활하게 작동하고 있습니다.',
      blindSpotQuestions: ['교육 횟수는 많은데 실제 학생 참여율이 낮은 이유는 무엇인가?'],
      persuasionPoint: '교양 필수·비교과 마일리지 연계를 통한 학생 참여 구조화',
    },
    {
      id: 'e-collection-undergrad',
      source: 'collection',
      target: 'undergrad',
      status: metrics.loansPerStudent < 5.0 ? 'broken' : 'strong',
      label: metrics.loansPerStudent < 5.0 ? '대출 저조' : '장서 활용',
      antInterpretation:
        metrics.loansPerStudent < 5.0
          ? '보유 장서와 학부생의 학습 수요 간 미스매치로 1인당 대출이 저조합니다.'
          : '장서가 학부생의 대출 및 학습 활동으로 잘 연결되고 있습니다.',
      blindSpotQuestions: ['최근 3년 신간 도서의 대출 회전율은 기존 장서 대비 몇 배인가?'],
      persuasionPoint: '학생 수요 기반 신간·전자책 큐레이션 투자 효과 입증',
    },
    {
      id: 'e-collection-grad',
      source: 'collection',
      target: 'grad',
      status: metrics.fullTextDownloadsPerStudent < 35 ? 'weak' : 'strong',
      label: '연구 DB 활용',
      antInterpretation:
        '상용 DB와 전자저널은 대학원생·교수의 연구 생산성과 직결됩니다. 구독 취소나 홍보 부족 시 연구자 행위자가 도서관 밖으로 이탈합니다.',
      blindSpotQuestions: ['학문 분야별 핵심 저널 미구독으로 인한 원문복사 요청 추이는 어떠한가?'],
      persuasionPoint: '연구 경쟁력 및 논문 실적 제고를 위한 핵심 DB 안정 구독',
    },
    {
      id: 'e-space-undergrad',
      source: 'space',
      target: 'undergrad',
      status: primary === 'facility' ? 'broken' : 'strong',
      label: primary === 'facility' ? '공간 노후·이탈' : '학습공간 제공',
      antInterpretation:
        primary === 'facility'
          ? '노후화된 열람 공간과 부족한 협업 시설 때문에 학생들이 도서관 대신 외부 스터디카페로 이탈하고 있습니다.'
          : '학습 공간이 학생들의 체류와 학습을 안정적으로 지원하고 있습니다.',
      blindSpotQuestions: ['콘센트·무선망·그룹 협업실 부족에 대한 학생 민원이 누적되어 있는가?'],
      persuasionPoint: '학생 만족도·중도탈락 방지를 위한 학습공유공간(Learning Commons) 조성',
    },
    {
      id: 'e-opp-rinfo',
      source: 'opp',
      target: 'rinfo',
      status: 'strong',
      label: '통계·법령 연동',
      antInterpretation:
        'Rinfo 국가 통계와 평가지표(OPP)는 외부의 객관적 근거로 결합되어 본부 설득의 가장 강력한 지렛대가 됩니다.',
      blindSpotQuestions: ['평가 연도 외 평시에도 Rinfo 지표를 분기별로 모니터링하고 있는가?'],
      persuasionPoint: '국가 공시 데이터(대학알리미·Rinfo) 기반 대외 평판 리스크 제시',
    },
  ];

  const blindSpots: BlindSpotCard[] = [
    {
      id: 'bs-1',
      title:
        metrics.directorCommitteeCount >= 3 && (primary === 'budget' || primary === 'staff')
          ? '관장이 주요 위원회에 참여 중인데 왜 핵심 자원은 동결되었는가?'
          : '내부 운영 지표와 외부 자원 투입 간의 구조적 비대칭',
      severity: 'critical',
      surfaceFact: `관장 주요 위원회 참여 ${metrics.directorCommitteeCount}개, 종합 달성률 ${overallRate}%`,
      structuralContradiction:
        '거버넌스 점수만 보면 본부와 연결된 것처럼 보이지만, 실제로는 예산·인력 배분 테이블에서 도서관 의제가 번역되지 못하는 형식적 참여 상태일 가능성이 높습니다.',
      fieldCheckQuestion:
        '최근 2년간 위원회 회의록에서 도서관 예산/정원 안건이 정식 의결 사항으로 상정된 횟수를 확인해 보십시오.',
      category: primary,
    },
    {
      id: 'bs-2',
      title: '이용자 교육 횟수는 유지되는데 왜 학생 참여율과 대출은 정체되었는가?',
      severity: 'warning',
      surfaceFact: `연간 교육 ${metrics.educationSessionsPerYear}회 실시, 참가율 ${metrics.educationParticipationRate.toFixed(1)}%, 대출 ${metrics.loansPerStudent.toFixed(2)}권/인`,
      structuralContradiction:
        '공급자(사서) 중심의 교육 횟수 늘리기가 학부생의 학사 동선(교양 필수·과제)과 연결되지 않아 번역 실패가 발생하고 있습니다.',
      fieldCheckQuestion:
        '교육 참가자 중 중복 참여자 비율과, 단과대학별 참여 편차를 현장 데이터로 교차 검증해 보십시오.',
      category: 'usage',
    },
    {
      id: 'bs-3',
      title: '법령 기준(연간 2권) 및 그룹 평균 미달이 불러올 차기 인증 연쇄 리스크',
      severity: metrics.annualAddedBooksPerStudent < 2.0 ? 'critical' : 'info',
      surfaceFact: `1인당 연간 증가 책 수 ${metrics.annualAddedBooksPerStudent.toFixed(2)}권, 1인당 자료구입비 ${metrics.materialsBudgetPerStudent.toLocaleString()}원`,
      structuralContradiction:
        '단년도 평가에서는 다른 지표로 일부 상쇄될 수 있으나, 다년도로 누적되면 신간 결핍 → 대출 감소 → 학생 만족도 하락의 악순환으로 고착됩니다.',
      fieldCheckQuestion:
        '전체 자료구입비 중 해외 전자저널 고정 구독료가 차지하는 비중과 순수 신간 단행본 가용액을 분리 점검하십시오.',
      category: 'budget',
    },
  ];

  const rebuttals = buildDefaultRebuttals(primary, metrics);

  return {
    year,
    label: `${year}년 자체진단 (직접 입력)`,
    totalScore: Number(overallRate.toFixed(1)),
    maxTotalScore: 100,
    overallRate,
    domains,
    indicators,
    metrics,
    antNodes,
    antEdges,
    blindSpots,
    rebuttals,
    strengthenedConnections: ['직접 입력된 수치 기반으로 초기 ANT 네트워크가 구성되었습니다.'],
    newlyBrokenConnections: [`핵심 병목으로 '${BOTTLENECK_META[primary].label}'이(가) 감지되었습니다.`],
    summaryNote: `입력된 정량 지표 분석 결과 '${BOTTLENECK_META[primary].label}'이(가) 최우선 해결 과제로 도출되었습니다.`,
  };
}

/**
 * 병목 유형별 본부 예상 반박 5가지 & 대응 스크립트를 생성합니다.
 */
export function buildDefaultRebuttals(
  primary: BottleneckCategory,
  metrics: RawMetrics
): RebuttalItem[] {
  const baseByCategory: Record<BottleneckCategory, RebuttalItem[]> = {
    budget: [
      {
        id: 'reb-b1',
        category: 'budget',
        objection: '"학령인구 감소와 등록금 동결로 전 부서 예산을 삭감 중인데, 도서관만 증액할 수 없습니다."',
        antReframing:
          '예산팀의 "형평성 논리"를 "대학 전체의 법령·인증 방어 비용"으로 프레임을 전환합니다.',
        responseScript:
          '전 부서의 긴축 기조에 깊이 공감합니다. 다만 도서관 자료구입비는 일반 경상비와 달리 대학도서관진흥법 시행령(1인당 연간 2권)과 대학기관평가인증 핵심 지표에 직결됩니다. 현재 본교는 ' +
          `${metrics.annualAddedBooksPerStudent.toFixed(2)}권으로 법령 기준에 미달해 인증 감점 리스크가 현실화되고 있습니다. ` +
          '전면 증액이 아니라 법령 미충족 구간을 해소하는 최소 방어선 수준의 핀셋 편성을 요청드리는 것입니다.',
        legalBadges: ['대학도서관진흥법 시행령 제4조', '대학기관평가인증 4주기 기준'],
      },
      {
        id: 'reb-b2',
        category: 'budget',
        objection: '"요즘 학생들은 종이책을 잘 안 보는데, 자료구입비를 늘린다고 대출이 늘까요?"',
        antReframing:
          '이용 저조의 원인을 학생 탓에서 "신간·전자책 공급 단절(네트워크 병목)"으로 재정의합니다.',
        responseScript:
          '학생들이 책을 안 읽는 것이 아니라, 최신 전공서와 전자책(e-Book) 공급이 끊겨 도서관에서 원하는 자료를 찾지 못하는 것입니다. 자료구입비의 상당 부분이 해외 DB 구독료 인상에 소진되면서 신간 단행본과 전자책 확충이 멈췄습니다. 희망도서와 e-Book 예산을 복원하면 즉각적인 대출·원문 이용 반등으로 이어집니다.',
        legalBadges: ['대학도서관 평가편람 (장서·이용 연계)', 'Rinfo 전자자료 이용통계'],
      },
      {
        id: 'reb-b3',
        category: 'budget',
        objection: '"전자저널 구독료가 너무 비싼데, 이용률이 낮은 DB를 과감히 해지해서 자체 충당하면 되지 않나요?"',
        antReframing:
          '도서관이 이미 수행한 구독 최적화 자구 노력을 수치로 입증하고 추가 삭감의 연구 타격을 제시합니다.',
        responseScript:
          '도서관은 이미 매년 이용통계(COUNTER) 기반 단가 분석을 통해 저이용 패키지를 정리하고 컨소시엄(KERIS/KESLI) 공동구매로 비용을 절감해 왔습니다. 현재 남은 구독 자원은 대학원생과 교수진의 논문 게재에 필수적인 핵심 DB이며, 이를 추가 해지할 경우 대학 연구실적과 BK21 등 국고사업 평가에 직접적인 타격이 발생합니다.',
        legalBadges: ['KERIS·KESLI 컨소시엄 기준', '대학 연구경쟁력 평가 지표'],
      },
      {
        id: 'reb-b4',
        category: 'budget',
        objection: '"대학혁신지원사업 등 국고사업비로 일시 구매하면 교비 부담을 줄일 수 있지 않나요?"',
        antReframing:
          '국고사업비의 한시성·집행 제한을 설명하고 교비 기본 예산과 국고 투자의 역할 분담을 제안합니다.',
        responseScript:
          '국고사업비는 단년도 사업 성격이 강해 매년 갱신해야 하는 핵심 학술 DB와 기본 전공장서의 안정적 유지에 한계가 있습니다. 기본 자료구입비(법령 충족분)는 교비로 안정화하고, AI 기반 전자책 큐레이션이나 학습공간 혁신 같은 전략 사업은 국고사업비와 매칭하는 이원화 전략을 제안드립니다.',
        legalBadges: ['대학혁신지원사업 집행지침', '대학도서관 발전종합계획'],
      },
      {
        id: 'reb-b5',
        category: 'budget',
        objection: '"관장님이 주요 위원회에 계속 참여하셨는데, 왜 이제 와서 위기라고 하시나요?"',
        antReframing:
          '단년도 점수 뒤에 가려진 다년도 누적 단절(사각지대)을 객관적 추이 데이터로 설명합니다.',
        responseScript:
          '그동안 우수한 인적·제도적 기반과 사서들의 자구 노력으로 종합 점수를 방어해 왔습니다. 그러나 환율 상승과 예산 동결이 3년 이상 누적되면서 이제는 내부 효율화만으로 상쇄할 수 있는 임계점을 넘었습니다. 이번 ANT 진단을 통해 선제적으로 위기 신호를 보고드리는 것입니다.',
        legalBadges: ['다년도 자체진단 추이 분석', '대학알리미 공시 지표'],
      },
    ],
    staff: [
      {
        id: 'reb-s1',
        category: 'staff',
        objection: '"전 교직원 정원이 동결된 상황인데 도서관에만 정규직 사서 TO를 배정하기 어렵습니다."',
        antReframing:
          '일반 행정직 증원이 아닌 "법령 기준 및 전문 연구지원 필수 인력 확보"로 프레임을 전환합니다.',
        responseScript:
          `현재 본교 재학생 1,000명당 도서관 직원 수는 ${metrics.staffPer1000Students.toFixed(2)}명, 정규직 사서 비율은 ${metrics.fullTimeLibrarianRatio.toFixed(1)}%로 동종 그룹 평균에 크게 미달합니다. ` +
          '대학도서관진흥법은 전문 사서 배치를 명시하고 있으며, 인력 부족은 단순 업무 지연이 아니라 이용자 교육과 연구지원 서비스의 전면 단절로 이어지고 있습니다.',
        legalBadges: ['대학도서관진흥법 제11조(사서 배치)', '대학도서관 평가 인력 영역'],
      },
      {
        id: 'reb-s2',
        category: 'staff',
        objection: '"정규직 대신 계약직이나 근로장학생을 늘려서 운영하면 인건비를 아낄 수 있지 않나요?"',
        antReframing:
          '단순 대출·반납 업무와 고부가가치 전문 사서(교육·연구지원·전자자원 협상) 업무의 차이를 명확히 합니다.',
        responseScript:
          '단순 열람실 관리나 도서 배가는 근로장학생으로 보조할 수 있으나, 해외 학술 DB 라이선스 협상, 연구데이터 관리, 교과연계 정보활용교육은 고도의 전문성과 연속성이 필요합니다. 잦은 비정규직 교체는 업무 노하우 단절을 초래해 오히려 전자자원 예산 낭비와 학생 만족도 하락으로 이어집니다.',
        legalBadges: ['평가편람 정규직 사서 비율 지표', '사서 전문성 및 직무연수 기준'],
      },
      {
        id: 'reb-s3',
        category: 'staff',
        objection: '"무인 대출반납기와 AI 검색 시스템이 도입되었는데 왜 사람이 더 필요한가요?"',
        antReframing:
          '자동화로 줄어든 단순 노동과 반대로 급증한 디지털·AI 연구지원 수요를 대비시킵니다.',
        responseScript:
          '자동화 장비는 단순 대출·반납만 대체할 뿐입니다. 반대로 생성형 AI 활용 윤리 교육, 연구자 논문 분석(SciVal 등), 전자자원 접근 오류 대응, 오픈액세스(OA) 지원 등 사서가 직접 개입해야 하는 고난도 서비스 수요는 과거보다 2배 이상 증가했습니다.',
        legalBadges: ['제3차 대학도서관 진흥종합계획', 'AI·디지털 리터러시 교육 기준'],
      },
      {
        id: 'reb-s4',
        category: 'staff',
        objection: '"타 부서에서 일반 행정직원을 도서관으로 순환 보직해 주면 해결되지 않나요?"',
        antReframing:
          '평가지표상 "사서 자격 소지 전문 인력" 요건을 근거로 전문성 확보의 불가피성을 제시합니다.',
        responseScript:
          '대학도서관 평가와 법령 기준은 단순 총인원이 아니라 "사서 자격증을 보유한 정규직 사서 비율"을 핵심으로 평가합니다. 전문 자격이 없는 단기 순환 보직은 지표 개선 효과가 없으며, 현장 교육 및 장서 개발 업무의 연속성을 확보하기 어렵습니다.',
        legalBadges: ['대학도서관진흥법 시행령 별표', '대학알리미 사서 현황 공시'],
      },
      {
        id: 'reb-s5',
        category: 'staff',
        objection: '"이용률이 떨어지고 있는데 인력을 먼저 늘려달라는 건 앞뒤가 맞지 않지 않나요?"',
        antReframing:
          '인력 부족이 이용률 저하의 결과물이 아니라 "원인(네트워크 번역 단절)"임을 인과 구조로 반증합니다.',
        responseScript:
          'ANT 네트워크 진단 결과 이용률 정체는 사서 과부하로 인해 학부생·대학원생 대상 홍보, 교과연계 교육, 맞춤형 큐레이션이 중단된 데서 기인합니다. 최소 1~2명의 교육·연구지원 전담 사서를 확충하면 교육 참가율과 DB 원문 이용률을 즉각 반등시킬 수 있습니다.',
        legalBadges: ['ANT 인과 단절 진단 결과', '이용자 교육·서비스 성과 지표'],
      },
    ],
    usage: [
      {
        id: 'reb-u1',
        category: 'usage',
        objection: '"도서관이 알아서 홍보를 열심히 하면 될 일인데, 왜 교무처·학생처 협조까지 필요한가요?"',
        antReframing:
          '도서관 단독 홍보의 한계를 짚고, 학사 제도(교양·비교과)와의 제도적 번역이 필수임을 설득합니다.',
        responseScript:
          `도서관은 이미 연간 ${metrics.educationSessionsPerYear}회의 교육을 개설했으나, 자발적 참여만으로는 참가율이 ${metrics.educationParticipationRate.toFixed(1)}%에 머물러 있습니다. ` +
          '신입생 필수 교양이나 비교과 마일리지에 정보활용교육을 1시간만 연동해도 참여율이 2배 이상 급증하며 이는 학생 핵심역량 성과로 직결됩니다.',
        legalBadges: ['대학기관평가인증 학생지원 영역', '비교과 교육과정 연계 우수사례'],
      },
      {
        id: 'reb-u2',
        category: 'usage',
        objection: '"학생들이 스마트폰과 AI만 쓰는데 도서관 대출 지표가 여전히 중요한가요?"',
        antReframing:
          '종이책 대출뿐 아니라 e-Book·상용DB 원문 다운로드까지 포괄하는 학술 정보 활용 역량으로 확장합니다.',
        responseScript:
          '맞습니다. 그래서 종이책만이 아니라 전자책(e-Book)과 상용 DB 원문 다운로드가 핵심 평가 지표로 반영됩니다. AI 시대일수록 검증된 학술 원문을 탐색하고 인용하는 리터러시가 대학 교육의 질을 좌우하며, 이는 도서관 평가의 핵심 배점 항목입니다.',
        legalBadges: ['대학도서관 평가 이용 영역', 'Rinfo 전자자료 활용 지표'],
      },
      {
        id: 'reb-u3',
        category: 'usage',
        objection: '"예산과 인력은 충분한데 이용률이 낮다면 도서관 운영 방식의 문제 아닌가요?"',
        antReframing:
          '책임 공방을 피하고, 공급자 중심에서 학생 동선 중심의 서비스 재설계 실행안을 먼저 제시합니다.',
        responseScript:
          '지적해 주신 부분을 무겁게 받아들입니다. 도서관 역시 기존 일방향 안내 방식의 한계를 확인했습니다. 이에 학과별 맞춤형 찾아가는 교육, 모바일 e-Book 큐레이션, 과제 연계 리딩리스트 운영으로 전면 전환하고자 하며, 이를 위한 최소한의 학사 연동과 운영비 재배치를 요청드립니다.',
        legalBadges: ['이용자 만족도 및 환류 지표', '서비스 혁신 실행 계획'],
      },
      {
        id: 'reb-u4',
        category: 'usage',
        objection: '"e-Book을 늘려도 동시 접속 제한 때문에 학생들이 불편해하지 않나요?"',
        antReframing:
          '수요 기반 다중 라이선스(구독형 e-Book) 도입으로 예산 대비 이용 효율을 극대화할 수 있음을 설명합니다.',
        responseScript:
          '초기 소장형 e-Book의 단점을 보완하기 위해 최근에는 인기 전공·교양 도서에 다중 접속이 가능한 구독형 플랫폼을 병행 도입합니다. 적은 비용으로도 대기 시간 없이 즉각 대출이 가능해 1인당 대출 및 이용 만족도를 가장 빠르게 끌어올릴 수 있습니다.',
        legalBadges: ['전자책 이용통계 기준', '학생 학습자원 접근성 지표'],
      },
      {
        id: 'reb-u5',
        category: 'usage',
        objection: '"대학원생들은 학과 연구실에서 자체적으로 자료를 찾는데 도서관 지원이 필요한가요?"',
        antReframing:
          '대학원생의 연구 생산성과 논문 투고 효율을 높이는 도서관의 연구지원 파트너 역할을 강조합니다.',
        responseScript:
          '대학원생들이 연구실에서 접속하는 해외 논문 DB와 참고문헌 관리 도구(EndNote 등)가 모두 도서관이 구독·지원하는 인프라입니다. 학과 맞춤형 연구지원 워크숍을 정례화하면 원문 다운로드 증가뿐 아니라 대학 전체의 SCI급 논문 실적 제고로 이어집니다.',
        legalBadges: ['대학원 연구지원 서비스 지표', '학술정보 원문 활용도'],
      },
    ],
    facility: [
      {
        id: 'reb-f1',
        category: 'facility',
        objection: '"강의실과 실험실 보수가 급한데, 도서관 리모델링까지 투자할 여력이 없습니다."',
        antReframing:
          '도서관은 특정 학과가 아닌 "전체 재학생이 매일 사용하는 대표 학습 인프라"임을 강조합니다.',
        responseScript:
          '단과대 실험실 보수의 시급성도 잘 압니다. 다만 도서관은 모든 학과 재학생과 예비 신입생이 대학의 교육 수준을 체감하는 핵심 공용 인프라입니다. 최근 3년간 1인당 투자비가 ' +
          `${metrics.facilityInvestmentPerStudent.toLocaleString()}원에 그쳐 공간 만족도가 ${metrics.spaceSatisfactionScore.toFixed(1)}점으로 정체된 만큼, 단계적 리모델링이 시급합니다.`,
        legalBadges: ['대학도서관 평가 시설·환경 영역', '교육환경 개선 투자 지표'],
      },
      {
        id: 'reb-f2',
        category: 'facility',
        objection: '"열람실 좌석이 시험 기간 말고는 비어 있는데 왜 공간을 고쳐야 하나요?"',
        antReframing:
          '빈 좌석이 "수요 부재"가 아니라 "칸막이형 노후 공간과 현대적 협업 학습 수요 간의 미스매치"임을 설명합니다.',
        responseScript:
          '평시 열람실이 비는 이유는 학생들이 공부할 공간이 필요 없어서가 아니라, 노트북 전원·무선망·팀플 협업이 불가능한 구형 칸막이 열람실을 외면하고 교외 스터디카페로 이탈하기 때문입니다. 개방형 러닝커먼스로 전환한 타 대학 사례에서는 평시 이용률이 2배 이상 증가했습니다.',
        legalBadges: ['학습공유공간(Learning Commons) 우수사례', '공간 이용 만족도 조사'],
      },
      {
        id: 'reb-f3',
        category: 'facility',
        objection: '"대규모 리모델링은 수십억이 드는데 당장 편성하기 불가능합니다."',
        antReframing:
          '일괄 대형 공사가 아닌 "3개년 단계별·층별 핀셋 개선 + 국고사업 매칭" 로드맵을 제시합니다.',
        responseScript:
          '전 층 일괄 공사를 요청드리는 것이 아닙니다. 학생 체감도가 가장 높은 1층 로비·협업존과 노후 냉난방·전원 인프라를 1차로 개선하는 3개년 분할 로드맵을 수립했습니다. 대학혁신지원사업 교육환경개선 트랙과 매칭하면 교비 부담을 절반 이하로 낮출 수 있습니다.',
        legalBadges: ['3개년 환경개선 투자비 지표', '대학혁신지원사업 공간혁신 트랙'],
      },
      {
        id: 'reb-f4',
        category: 'facility',
        objection: '"시설 개선이 대학도서관 평가 점수에 실제로 얼마나 큰 영향을 주나요?"',
        antReframing:
          '시설 점수의 직접 배점뿐 아니라 학생 체류 → 장서 대출 → 이용 만족도로 이어지는 연쇄 효과를 제시합니다.',
        responseScript:
          '최근 3년간 1인당 환경개선 투자비와 공간 만족도는 시설 영역의 핵심 정량·정성 지표일 뿐만 아니라, 학생을 물리적 도서관으로 유입시켜 대출·교육 참여까지 함께 끌어올리는 네트워크 관문 역할을 합니다.',
        legalBadges: ['대학도서관 평가 시설·환경 지표', '대학기관평가인증 교육시설 기준'],
      },
      {
        id: 'reb-f5',
        category: 'facility',
        objection: '"장애학생이나 야간 이용 안전 문제는 현재 규정 위반 사항이 없지 않나요?"',
        antReframing:
          '최소 법규 준수를 넘어선 포용적 학습환경 및 ESG·안전 평가 대응의 선제적 필요성을 제시합니다.',
        responseScript:
          '현재 최소 기준은 유지하고 있으나, 노후 승강기·보조공학기기·야간 안전 동선은 장애학생 지원 평가와 대학 ESG 경영 지표에서 점차 비중이 높아지고 있습니다. 환경개선 투자 시 배리어프리 요소를 통합 설계하면 복수의 대학 평가를 동시에 충족할 수 있습니다.',
        legalBadges: ['장애대학생 교육복지 지원 평가', '대학도서관 시설 안전 기준'],
      },
    ],
    governance: [
      {
        id: 'reb-g1',
        category: 'governance',
        objection: '"도서관장도 처장급 보직인데 굳이 모든 주요 위원회에 다 들어가야 하나요?"',
        antReframing:
          '직위 예우 문제가 아니라 대학 중장기 발전계획·예산·교육과정과의 실질적 연동을 강조합니다.',
        responseScript:
          '단순히 위원회 수를 늘리려는 것이 아닙니다. 도서관은 대학 전체의 교육·연구를 지원하는 핵심 인프라인데, 기획·예산·교무 위원회에서 배제되면 학사 개편이나 신규 학과 설립 시 필요한 학술자원 계획이 사후적으로 누락됩니다. 이는 평가 편람의 거버넌스 지표에서도 핵심적으로 점검하는 사항입니다.',
        legalBadges: ['대학도서관 평가 거버넌스 지표', '대학도서관진흥법 제9조(발전계획)'],
      },
      {
        id: 'reb-g2',
        category: 'governance',
        objection: '"도서관 운영위원회가 이미 있는데 본부 위원회까지 참여할 필요가 있나요?"',
        antReframing:
          '내부 자문기구(도서관 운영위)와 실제 예산·정원 결정기구(본부 위원회)의 권한 격차를 짚습니다.',
        responseScript:
          '도서관 운영위원회는 내부 자문·심의 기구로서 예산과 정원을 직접 의결할 권한이 없습니다. 운영위에서 도출된 합리적 개선안이 본부 예산·인사 심의로 번역되기 위해서는 도서관장이 기획·교무 관련 핵심 위원회에 당연직으로 참여하는 구조가 반드시 필요합니다.',
        legalBadges: ['대학도서관 운영위원회 규정', '평가편람 의사결정 참여 지표'],
      },
      {
        id: 'reb-g3',
        category: 'governance',
        objection: '"도서관 발전계획은 도서관에서 자체 수립해서 보고하면 되는 것 아닌가요?"',
        antReframing:
          '대학 중장기 발전계획과 분리된 도서관 계획은 실행 예산이 담보되지 않는 형식 문서가 됨을 설명합니다.',
        responseScript:
          '대학도서관진흥법은 대학의 중장기 발전계획과 연계된 도서관 발전계획 수립을 규정하고 있습니다. 본부 기획처의 중장기 전략 지표에 도서관 핵심 목표가 연동되어야 연차별 예산과 인력이 일관성 있게 집행될 수 있습니다.',
        legalBadges: ['대학도서관진흥법 제9조', '대학 중장기 발전계획 연계 지표'],
      },
      {
        id: 'reb-g4',
        category: 'governance',
        objection: '"교수님 보직 임기가 2년이라 연속성이 떨어지는데 권한을 확대하기 어렵습니다."',
        antReframing:
          '관장 임기 한계를 보완할 "데이터 기반 연례 보고 체계와 사서 팀장급 실무 거버넌스"를 제안합니다.',
        responseScript:
          '보직 순환의 한계를 보완하기 위해 Rinfo와 LibANT 기반의 다년도 표준 진단 리포트를 정례화하고, 도서관장과 실무 사서 부서장이 공동으로 중장기 성과지표를 관리하는 연속성 확보 체계를 함께 구축하겠습니다.',
        legalBadges: ['대학도서관 자체진단 환류 체계', 'Rinfo 다년도 성과관리'],
      },
      {
        id: 'reb-g5',
        category: 'governance',
        objection: '"도서관 평가 결과가 대학 전체에 미치는 영향이 크지 않은 것 아닌가요?"',
        antReframing:
          '대학도서관 평가가 대학기관평가인증·대학알리미 공시·정부 재정지원사업과 촘촘히 연결됨을 입증합니다.',
        responseScript:
          '대학도서관 주요 지표(1인당 장서·자료구입비·이용 실적)는 대학알리미에 대외 공시되며, 대학기관평가인증의 교육여건 핵심 준거로 직접 활용됩니다. 거버넌스 강화를 통해 도서관 지표를 본부 차원에서 선제 관리하는 것이 대학 전체의 대외 신뢰도를 지키는 길입니다.',
        legalBadges: ['대학알리미 정보공시 기준', '대학기관평가인증 교육여건 준거'],
      },
    ],
  };

  return baseByCategory[primary];
}
