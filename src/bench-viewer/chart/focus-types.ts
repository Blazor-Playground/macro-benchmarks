export type FocusRange = '14d' | '1m' | '3m' | '6m' | '12m';
export type FocusFlavor = 'release-release' | 'default-release' | 'r2r-release' | 'r2r-aot';
export type FocusProfile = 'desktop' | 'mobile';
export type FocusBaselinePreset = 'no-workload' | 'native-relink';
export type FocusPreset = FocusBaselinePreset | 'default-publish' | 'aot';
export type FocusMonoSource = 'same-sdk-or-net11-ga' | 'net11-ga';
export interface FocusGraphVisibility {
    percentage: boolean;
    measurements: boolean;
}
export interface FocusSelection {
    flavor: FocusFlavor;
    startupProfile: FocusProfile;
}
export interface FocusFlavorOption {
    id: FocusFlavor;
    label: string;
    coreclrPreset: FocusPreset;
    monoPreset: FocusPreset;
    coreclrLabel: string;
    monoLabel: string;
    monoSource: FocusMonoSource;
}
export interface FocusCohort extends Omit<FocusFlavorOption, 'id' | 'label'> {
    baselinePreset: FocusBaselinePreset | null;
    usesBaseline: boolean;
    baselineDescription: string;
}
export type FocusSeries = 'coreclr' | 'mono' | 'percent' | 'coreclrBefore';
export type FocusRows = Record<string, (number | null)[]>;
export interface FocusEnvironment { os: string; arch: string; cpu?: string }
export type FocusEnvironmentRows = Record<string, (FocusEnvironment[] | null)[]>;

export interface FocusIndex {
    lastUpdated: string;
    apps: string[];
    weeks: string[];
    releases: string[];
}

export interface FocusColumn {
    sdkVersion: string;
    releaseDate: string;
    major: number;
    channel: string;
    sdkGitHash: string;
    sdkCommitDateTime: string | null;
    vmrGitHash: string;
    vmrCommitDateTime: string | null;
    runtimeGitHash: string;
    aspnetCoreGitHash: string;
    runtimePackVersion: string | null;
    aspnetCoreVersion: string | null;
    workloadVersion: string | null;
    bootstrapSdkVersion: string | null;
    bundledFrameworkTfm: string | null;
    runtimeCommitDateTime: string | null;
    runtimeCommitAuthor?: string | null;
    runtimeCommitMessage?: string | null;
    isRuntimeCustomBuild: boolean | null;
    isAspnetCoreCustomBuild: boolean | null;
    runtimePR: string | null;
    aspnetCorePR: string | null;
    runtimeSources?: Partial<Record<'mono' | 'coreclr', FocusRuntimeSource>>;
}

export interface FocusRuntimeSource {
    repo: string;
    ref: string;
    commit: string;
    committedAt: string;
    commitAuthor: string;
    commitMessage: string;
    sdkVersion: string | null;
    targetFramework: string | null;
    runtimePackVersion: string | null;
}

export interface FocusHeader {
    columns: FocusColumn[];
    apps: Record<string, string[]>;
    environments?: Record<string, string[]>;
}

export interface FocusBucket {
    path: string;
    header: FocusHeader;
    metrics: Record<string, FocusRows>;
    environments?: Record<string, FocusEnvironmentRows>;
}

export interface FocusPublication {
    index: FocusIndex;
    buckets: FocusBucket[];
}

export interface FocusObservation {
    id: string;
    sdkVersion: string;
    day: string;
    sdkCommitDateTime: string | null;
    runtimeCommitDateTime: string | null;
    sdkGitHash: string | null;
    runtimeGitHash: string | null;
    runtimePackVersion: string | null;
    vmrGitHash: string | null;
    vmrCommitDateTime: string | null;
    runtimeCommitAuthor: string | null;
    runtimeCommitMessage: string | null;
    measuredAt: string | null;
    sourceId: string | null;
    bucket: string;
    columnIndex: number;
    variant: FocusColumn;
}

export interface FocusWindow {
    mean: number;
    min: number;
    max: number;
    count: number;
    firstSdk: string;
    lastSdk: string;
    firstDay: string;
    lastDay: string;
}

export interface FocusComparison {
    value: number;
    magnitude: string;
    verdict: string;
    tone: 'better' | 'worse' | 'neutral';
}

export interface FocusPoint {
    coreclrBefore?: number | null;
    monoBaseline?: FocusObservation;
    environments?: { mono?: FocusEnvironment[]; coreclr?: FocusEnvironment[] };
    baselineSources?: Partial<Record<'mono' | 'coreclr', {
        repo?: string; ref: string; commit: string; sdk: string | null; tfm: string | null;
        committedAt?: string; commitAuthor?: string; commitMessage?: string; runtimePackVersion?: string | null;
    }>>;
    observation: FocusObservation;
    position: number;
    coreclr: number | null;
    mono: number | null;
    percent: number | null;
    issue: string | null;
    coreclrWindow: FocusWindow | null;
    monoWindow: FocusWindow | null;
    percentWindow: FocusWindow | null;
}

export interface FocusMetricDefinition {
    id: string;
    title: string;
    key: string | null;
    unit: 'ms' | 's' | 'MiB';
    divisor: number;
    description: string;
}

export interface FocusMetricReport extends FocusMetricDefinition {
    fixedReference?: FocusFixedReference;
    experiment?: FocusMetricExperimentOverlay;
    comparisonLabel?: string;
    coreclrBeforeLabel?: string;
    secondaryComparison?: FocusComparison | null;
    profile: FocusProfile;
    coreclrPreset: FocusPreset;
    monoPreset: FocusPreset;
    coreclrLabel: string;
    monoLabel: string;
    coreclrRowKey: string;
    monoRowKey: string;
    status: 'ready' | 'unsupported-metric' | 'unsupported-cohort' | 'no-history' | 'incomplete-pair' | 'invalid-value';
    message: string;
    points: FocusPoint[];
    latest: FocusPoint | null;
    comparison: FocusComparison | null;
    averageComparison: FocusComparison | null;
    hasNewerIncomplete: boolean;
    pairCount: number;
    ageDays: number | null;
}

export interface FocusFixedReference {
    value: number | null;
    label: string;
    measuredAt: string;
    sdkVersion: string;
    commit: string;
    dirty: boolean | null;
    rounds: number | null;
}

export interface FocusExperimentChip {
    label: string;
    url: string;
    component: 'runtime' | 'sdk' | 'aspnetcore' | 'mono';
    kind: 'base' | 'pr' | 'ref';
    tooltip?: string;
}

export interface FocusExperimentSummary {
    experimentId: string;
    title: string;
    note: string | null;
    createdAt: string;
    sdkVersion: string;
    workflowRunUrl: string | null;
    workflowRunId: number | null;
    harnessSha: string | null;
    includeHostRuntime: boolean;
    switches: string[];
    measuredApps: string[];
    availablePresets: string[];
    selectedPresetOverride: string;
    chips: FocusExperimentChip[];
}

export interface FocusMetricExperimentOverlay {
    experimentId: string;
    shortLabel: string;
    coreclrPreset: string;
    monoPreset: string | null;
    coreclrValue: number | null;
    coreclrEagerValue?: number | null;
    monoValue: number | null;
    percentValue: number | null;
    percentBaselineKind: 'experiment-mono' | 'live-mono' | null;
    deltaVsLiveCoreclr: FocusComparison | null;
    deltaEagerVsLiveCoreclr?: FocusComparison | null;
    deltaVsLiveMono: FocusComparison | null;
    deltaEagerVsLiveMono?: FocusComparison | null;
    replicas: number | null;
    measuredAt: string | null;
}

export interface FocusReport extends FocusSelection {
    comparisonKind?: 'local';
    experiment?: FocusExperimentSummary;
    flavorLabel: string;
    cohort: FocusCohort;
    app: string;
    apps: string[];
    range: FocusRange;
    startDay: string;
    endDay: string;
    lastUpdated: string;
    targetFrameworks: string[];
    availableStartDay: string | null;
    availableEndDay: string | null;
    excludedCustomBuilds: number;
    metrics: FocusMetricReport[];
}

export class FocusPublicationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'FocusPublicationError';
    }
}
