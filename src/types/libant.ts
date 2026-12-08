/**
 * LibANT 애플리케이션 전역 타입 정의
 * - 행위자-네트워크 이론(ANT) 기반 대학도서관 평가 진단, 다년도 비교,
 *   본부 설득 보고서, 반박 스크립트, 자원 투입 시뮬레이터를 포괄합니다.
 */

/** 대학도서관의 5대 핵심 병목 유형 */
export type BottleneckCategory =
  | 'budget'
  | 'staff'
  | 'usage'
  | 'facility'
  | 'governance';

/** 시뮬레이터 동작 모드 (거버넌스 병목 시 예산 또는 인력으로 매핑 가능) */
export type SimulatorMode = 'budget' | 'staff' | 'usage' | 'facility';

/** 메인 5개 탭 식별자 */
export type ActiveTab =
  | 'network'
  | 'trends'
  | 'report'
  | 'rebuttal'
  | 'simulator';

/** ANT 행위자 유형: 인간 행위자(원형) vs 비인간 행위자(둥근 사각형) */
export type ActorType = 'human' | 'nonhuman';

/** ANT 노드 상태 */
export type ActorStatus = 'active' | 'warning' | 'marginalized';

/** ANT 연결선(엣지) 상태 */
export type EdgeStatus = 'strong' | 'broken' | 'weak';

/** 인터랙티브 SVG ANT 네트워크 노드 */
export interface AntNode {
  id: string;
  label: string;
  subLabel: string;
  actorType: ActorType;
  status: ActorStatus;
  /** SVG 캔버스(viewBox 0 0 920 520) 내 X 좌표 */
  x: number;
  /** SVG 캔버스 내 Y 좌표 */
  y: number;
  /** 클릭 시 우측 패널에 표시될 ANT 관점 해석 */
  antInterpretation: string;
  /** 보고서에 드러나지 않은 현장 점검용 사각지대 질문 목록 */
  blindSpotQuestions: string[];
  /** 연결된 대표 정량 지표 요약 */
  relatedMetricSummary: string;
}

/** 인터랙티브 SVG ANT 네트워크 엣지(행위자 간 번역 연결) */
export interface AntEdge {
  id: string;
  source: string;
  target: string;
  status: EdgeStatus;
  /** 연결선 위에 표시될 짧은 번역/관계 라벨 */
  label: string;
  /** 클릭 시 우측 패널에 표시될 단절 또는 연결 원인(ANT 해석) */
  antInterpretation: string;
  /** 현장 확인이 필요한 사각지대 질문 목록 */
  blindSpotQuestions: string[];
  /** 본부 설득 시 활용할 핵심 논점 */
  persuasionPoint: string;
}

/** 하단 '보고서 사각지대(Blind Spot) 진단 카드' 구조 */
export interface BlindSpotCard {
  id: string;
  title: string;
  severity: 'critical' | 'warning' | 'info';
  /** 표면적으로 보고서에 드러난 사실 */
  surfaceFact: string;
  /** ANT 관점에서 포착한 구조적 모순 */
  structuralContradiction: string;
  /** 사서/도서관장이 현장에서 추가 검증해야 할 질문 */
  fieldCheckQuestion: string;
  /** 관련 병목 영역 */
  category: BottleneckCategory;
}

/** 개별 평가 지표 데이터 (연도별 지표명/달성률 기준 자동 매칭용) */
export interface IndicatorScore {
  /** 연도가 바뀌어도 매칭되는 표준화된 지표명 */
  indicatorName: string;
  /** 보고서 원문에 적힌 연도별 지표 번호 (예: "2-1", "Ⅲ-2") */
  originalCode: string;
  category: BottleneckCategory;
  earnedScore: number;
  maxScore: number;
  /** 만점 대비 달성률 (0~100%) */
  achievementRate: number;
  /** 원시 측정값 문자열 (예: "1.42권", "48,200원") */
  rawValue: string;
  /** 그룹 평균 또는 법령 기준 참고치 */
  benchmark: string;
}

/** 영역별 달성률 요약 */
export interface DomainAchievement {
  category: BottleneckCategory;
  domainName: string;
  achievementRate: number;
  groupAverageRate: number;
}

/** 시뮬레이터 및 정량 진단에 사용되는 핵심 수치 지표 */
export interface RawMetrics {
  /** 재학생 수 (명) */
  enrolledStudents: number;
  /** 대학 총결산액 (백만원) */
  totalUniversityBudget: number;
  /** 연간 자료구입비 (백만원) */
  materialsBudget: number;
  /** 재학생 1인당 자료구입비 (원) */
  materialsBudgetPerStudent: number;
  /** 대학 총결산 대비 자료구입비 비율 (%) */
  materialsBudgetRatio: number;
  /** 재학생 1인당 연간 증가 책 수 (권, 법령 기준 2권) */
  annualAddedBooksPerStudent: number;
  /** 도서관 총 직원 수 (명) */
  totalStaff: number;
  /** 정규직 사서 수 (명) */
  fullTimeLibrarians: number;
  /** 재학생 1,000명당 직원 수 (명) */
  staffPer1000Students: number;
  /** 정규직 사서 비율 (%) */
  fullTimeLibrarianRatio: number;
  /** 이용자 교육 참가율 (%) */
  educationParticipationRate: number;
  /** 연간 이용자 교육 실시 횟수 (회) */
  educationSessionsPerYear: number;
  /** 재학생 1인당 대출 책 수 (권) */
  loansPerStudent: number;
  /** 재학생 1인당 상용DB 원문 다운로드 (건) */
  fullTextDownloadsPerStudent: number;
  /** 최근 3년간 시설·환경개선 투자비 (백만원) */
  facilityInvestment3Yr: number;
  /** 재학생 1인당 3년 환경개선 투자비 (원) */
  facilityInvestmentPerStudent: number;
  /** 공간·시설 이용 만족도 (5점 만점) */
  spaceSatisfactionScore: number;
  /** 도서관장 교내 주요 위원회 참여 수 (개) */
  directorCommitteeCount: number;
}

/** 본부 예상 반박 & 대응 스크립트 카드 */
export interface RebuttalItem {
  id: string;
  category: BottleneckCategory;
  /** 대학본부가 제기할 예상 반박 */
  objection: string;
  /** 반박이 나오는 본부의 시각을 ANT로 재해석한 전략 포인트 */
  antReframing: string;
  /** 실제 회의/결재에서 활용할 대응 멘트 */
  responseScript: string;
  /** 인용할 법령·평가편람 근거 뱃지 목록 */
  legalBadges: string[];
}

/** 단일 연도 대학도서관 평가 보고서 데이터 */
export interface ReportData {
  year: number;
  label: string;
  totalScore: number;
  maxTotalScore: number;
  overallRate: number;
  domains: DomainAchievement[];
  indicators: IndicatorScore[];
  metrics: RawMetrics;
  antNodes: AntNode[];
  antEdges: AntEdge[];
  blindSpots: BlindSpotCard[];
  rebuttals: RebuttalItem[];
  /** 직전 연도 대비 강화된 네트워크 연결 요약 */
  strengthenedConnections: string[];
  /** 직전 연도 대비 새롭게 발생한 단절(악화 요인) 요약 */
  newlyBrokenConnections: string[];
  /** 해당 연도 종합 진단 코멘트 */
  summaryNote: string;
}

/** 대학 단위 다년도 데이터셋 */
export interface UniversityDataset {
  id: string;
  universityName: string;
  universityType: string;
  primaryBottleneck: BottleneckCategory;
  secondaryBottleneck: BottleneckCategory;
  /** 연도 오름차순으로 정렬된 다년도 보고서 배열 */
  reports: ReportData[];
  source: 'demo' | 'pdf' | 'manual';
}

/** 시뮬레이터 사용자 조작 상태 (탭 3 보고서와 실시간 연동) */
export interface SimulatorConfig {
  mode: SimulatorMode;
  /** 예산 모드: 자료구입비 증액률 (%) */
  budgetIncreasePercent: number;
  /** 인력 모드: 정규직 사서 충원 인원 (명) */
  staffAdditions: number;
  /** 이용·서비스 모드: 이용교육 확대 및 e-Book/홍보 강화 강도 (0~100%) */
  usageProgramBoost: number;
  /** 시설 모드: 향후 3년 환경개선 추가 투자비 (백만원) */
  facilityExtraInvestmentMillion: number;
}

/** 시뮬레이터 계산 결과 요약 (탭 5 표시 및 탭 3 보고서 자동 반영용) */
export interface SimulationOutput {
  mode: SimulatorMode;
  headline: string;
  requestSummary: string;
  budgetRequiredText: string;
  kpiComparisons: Array<{
    label: string;
    current: string;
    projected: string;
    targetStatus: 'met' | 'improved' | 'gap';
    benchmarkLabel: string;
  }>;
}
