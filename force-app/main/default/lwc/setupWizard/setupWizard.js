import { LightningElement, track, wire } from 'lwc';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import { getRecord } from 'lightning/uiRecordApi';
import USER_ID from '@salesforce/user/Id';
import getMetricsLibrary from '@salesforce/apex/dashboardController.getMetricsLibrary';
import getObjectFields   from '@salesforce/apex/objectFieldService.getFields';
import getIndustries     from '@salesforce/apex/dashboardController.getIndustries';
import saveDataSource    from '@salesforce/apex/dashboardController.saveDataSource';
import getActiveUsers from '@salesforce/apex/dashboardController.getActiveUsers';
import saveTargets    from '@salesforce/apex/dashboardController.saveTargets';

import generateDashboard  from '@salesforce/apex/dashboardController.generateDashboard';
import loadSampleData     from '@salesforce/apex/dashboardController.loadSampleData';
import clearSampleData    from '@salesforce/apex/dashboardController.clearSampleData';
import hasCurrentWeekData from '@salesforce/apex/dashboardController.hasCurrentWeekData';
import scheduleJob        from '@salesforce/apex/JobManagementService.scheduleJob';
import getJobStatus from '@salesforce/apex/JobManagementService.getJobStatus';
import abortJob     from '@salesforce/apex/JobManagementService.abortJob';
import runNow       from '@salesforce/apex/JobManagementService.runNow';
import { refreshApex } from '@salesforce/apex';
import { NavigationMixin } from 'lightning/navigation';


const STEP_LABELS    = ['Welcome', 'Select Metrics', 'Data Source', 'Set Targets', 'Generate'];
const STEP_SUBLABELS = ['Overview', 'Choose KPIs',  'Map Fields',  'Set Goals',   'Go Live'];

const CATEGORIES = ['Revenue', 'Pipeline', 'Conversion', 'Activity'];

const CATEGORY_META = {
    Revenue:    { icon: 'utility:moneybag',    slug: 'revenue'    },
    Pipeline:   { icon: 'utility:opportunity', slug: 'pipeline'   },
    Conversion: { icon: 'utility:chart',       slug: 'conversion' },
    Activity:   { icon: 'utility:activity',    slug: 'activity'   }
};


const FIELD_AGGREGATION_HINTS = {
    patterns: [
        { match: /^id$/i,                                            suggestions: ['COUNT', 'WIN_RATE', 'CONVERSION_RATE', 'AVG_DAYS', 'RATIO', 'STALLED_COUNT', 'QUOTE_RATIO'] },
        { match: /(amount|value|revenue|price|cost|total|salary)/i,  suggestions: ['SUM', 'AVG', 'COUNT'] },
        { match: /(date|time|day)/i,                                 suggestions: ['AVG_DAYS', 'COUNT'] },
        { match: /(rate|ratio|percent|pct)/i,                        suggestions: ['WIN_RATE', 'CONVERSION_RATE', 'RATIO', 'QUOTE_RATIO'] },
        { match: /(count|number|num|qty|quantity)/i,                 suggestions: ['COUNT', 'SUM'] }
    ],
    forField(fieldName) {
        if (!fieldName) return AGGREGATION_OPTIONS;
        for (const p of FIELD_AGGREGATION_HINTS.patterns) {
            if (p.match.test(fieldName)) {
                return AGGREGATION_OPTIONS.filter(o => p.suggestions.includes(o.value));
            }
        }
        return AGGREGATION_OPTIONS;
    }
};

const FILTER_OPERATORS = [
    { label: '= (equals)',       value: '='      },
    { label: '!= (not equals)',  value: '!='     },
    { label: '> (greater than)', value: '>'      },
    { label: '< (less than)',    value: '<'      },
    { label: '>= (at least)',    value: '>='     },
    { label: '<= (at most)',     value: '<='     },
    { label: 'IN',               value: 'IN'     },
    { label: 'NOT IN',           value: 'NOT IN' },
    { label: 'LIKE',             value: 'LIKE'   }
];

const SOURCE_OBJECT_OPTIONS = [
    { label: 'Opportunity',  value: 'Opportunity'  },
    { label: 'Lead',         value: 'Lead'         },
    { label: 'Contact',      value: 'Contact'      },
    { label: 'Task',         value: 'Task'         },
    { label: 'Event',        value: 'Event'        },
    { label: 'EmailMessage', value: 'EmailMessage' },
    { label: 'Account',      value: 'Account'      }
];

const AGGREGATION_OPTIONS = [
    { label: 'COUNT',               value: 'COUNT'           },
    { label: 'SUM',                 value: 'SUM'             },
    { label: 'AVG',                 value: 'AVG'             },
    { label: 'Win Rate (%)',         value: 'WIN_RATE'        },
    { label: 'Conversion Rate (%)', value: 'CONVERSION_RATE' },
    { label: 'Avg Days to Close',   value: 'AVG_DAYS'        },
    { label: 'Pipeline Ratio',      value: 'RATIO'           },
    { label: 'Stalled Count',       value: 'STALLED_COUNT'   },
    { label: 'Sum by Product',      value: 'SUM_BY_PRODUCT'  },
    { label: 'Quote Ratio (%)',     value: 'QUOTE_RATIO'     }
];

// Pre-filled target defaults keyed by the metric Name.
// Adjust values to reflect realistic ranges for a $10M–$30M manufacturing SMB.
const TARGET_DEFAULTS_BY_NAME = {
    'Total Revenue (MTD)':          250000,
    'Revenue vs. Target':           250000,
    'Average Deal Size':            25000,
    'Revenue by Product Line':      100000,
    'Total Pipeline Value':         1000000,
    'Pipeline Coverage Ratio':      3,
    'New Opportunities This Week':  5,
    'Deals in Negotiation':         10,
    'Stalled Deals Count':          5,
    'Win Rate':                     30,
    'Average Days to Close':        45,
    'Lead Conversion Rate':         15,
    'Quote-to-Close Ratio':         40,
    'Tasks Completed This Week':    50,
    'Meetings Held This Week':      20,
    'Emails Sent This Week':        100,
    'Overdue Tasks':                0,
    'Contacts Added This Week':     10
};

export default class setupWizard extends NavigationMixin(LightningElement) {
    @track currentStep = 1;

    @track selectedIndustry = '';
    @track _industryList = [];


    @track metricsFromServer = [];
    @track metricsLoadError  = null;
    @track wireResolved      = false;

    @track selectedMetrics = {};
    @track searchTerm = '';

    @track fieldMappings = {};
    @track metricFilters = {};
    @track filterLogic = {};
    @track objectFieldsCache = {};
_isSavingDataSource = false;
_isSavingTargets    = false;
    @track metricTargets = {};    
@track _userList     = [];

@track _generateStatus   = 'idle';   // 'idle' | 'generating' | 'done' | 'error'
@track _sampleStatus     = 'idle';   // 'idle' | 'loading' | 'loaded' | 'clearing' | 'cleared' | 'error'
@track _generateError    = '';
@track _sampleError      = '';
@track _hasSampleData    = false;

@wire(getIndustries)
wiredIndustries({ data, error }) {
    if (data) {
        this._industryList = data;
    } else if (error) {
        console.error('Failed to load industries:', error?.body?.message);
    }
}

@track _jobStatus       = null;
@track isJobCalculating = false;


_jobStatusWireResult;
 
@wire(getJobStatus)
wiredJobStatus(result) {
    this._jobStatusWireResult = result;
    if (result.data) {
        this._jobStatus = result.data;
    }
}

@wire(getActiveUsers)
wiredUsers({ data, error }) {
    if (data) {
        this._userList = data.map(u => ({ label: u.name, value: u.id }));
    } else if (error) {
        console.error('Failed to load users:', error?.body?.message);
    }
}


get industryPills() {
    return this._industryList.map(ind => ({
        label:   ind,
        value:   ind,
        pillCss: 'industry-pill' + (this.selectedIndustry === ind ? ' industry-pill--selected' : '')
    }));
}

handleIndustryPillClick(event) {
    const val = event.currentTarget.dataset.value;
    this.selectedIndustry = this.selectedIndustry === val ? '' : val;

    if (this.metricsFromServer.length === 0) return;
    const updated = {};
    this.metricsFromServer.forEach(m => {
        if (this.selectedIndustry && m.industryDefaults) {
            const industries = m.industryDefaults.split(';').map(s => s.trim());
            updated[m.metricId] = industries.includes(this.selectedIndustry);
        } else {
            updated[m.metricId] = m.isDefault;
        }
    });
    this.selectedMetrics = updated;
}

    _wiredMetricsResult;

@wire(getMetricsLibrary)
wiredMetrics(result) {
    this._wiredMetricsResult = result;
    const { error, data } = result;
    this.wireResolved = true;

    if (data) {
        this.metricsFromServer = data;
        this.metricsLoadError  = null;

        const sel     = {};
        const map     = {};
        const filters = {};
        const logic   = {};

        data.forEach(m => {
            sel[m.metricId] = m.isDefault;
            map[m.metricId] = {
                sourceObject:   m.sourceObject   || '',
                sourceField:    m.sourceField    || '',
                aggregation:    m.aggregation    || '',
                filterCriteria: m.filterCriteria || ''
            };
            if (m.filterCriteria) {
                try {
                    const parsed = JSON.parse(m.filterCriteria);
                    logic[m.metricId] = parsed.logic || 'AND';
                    filters[m.metricId] = (parsed.conditions || []).length > 0
                        ? parsed.conditions.map(c => ({
                            id:       this._uid(),
                            field:    c.field    || '',
                            operator: c.operator || '=',
                            value:    c.value    || ''
                        }))
                        : [{ id: this._uid(), field: '', operator: '=', value: '' }];
                } catch (e) {
                    filters[m.metricId] = [{ id: this._uid(), field: '', operator: '=', value: '' }];
                    logic[m.metricId]   = 'AND';
                }
            } else {
                filters[m.metricId] = [{ id: this._uid(), field: '', operator: '=', value: '' }];
                logic[m.metricId]   = 'AND';
            }
        });

        // ── Step 4 target defaults ───────────────────────────────────────
const targets = {};
data.forEach(m => {
    targets[m.metricId] = {
targetValue: m.targetValue != null ? m.targetValue : (TARGET_DEFAULTS_BY_NAME[m.name] ?? null),
        warningThreshold: m.warningThreshold != null ? m.warningThreshold : 80,
        dangerThreshold:  m.dangerThreshold  != null ? m.dangerThreshold  : 60,
        ownerId:          m.userId || USER_ID  // Default to current user if no owner set
    };
});
this.metricTargets = targets;

        this.selectedMetrics = sel;
        this.fieldMappings   = map;
        this.metricFilters   = filters;
        this.filterLogic     = logic;

        // Pre-fetch fields for source objects already saved on metrics
        const objectsToFetch = [...new Set(
            data.map(m => m.sourceObject).filter(Boolean)
        )];
        objectsToFetch.forEach(obj => {
            if (!this.objectFieldsCache[obj]) {
                getObjectFields({ objectName: obj })
                    .then(fields => {
                        this.objectFieldsCache = { ...this.objectFieldsCache, [obj]: fields };
                    })
                    .catch(() => {});
            }
        });

    } else if (error) {
        this.metricsLoadError = error?.body?.message || 'Failed to load metrics.';
        this.dispatchEvent(new ShowToastEvent({
            title:   'Error loading metrics',
            message: this.metricsLoadError,
            variant: 'error'
        }));
    }
}

    _uid() { return Math.random().toString(36).slice(2, 9); }

    get isStep1() { return this.currentStep === 1; }
    get isStep2() { return this.currentStep === 2; }
    get isStep3() { return this.currentStep === 3; }
    get isStep4() { return this.currentStep === 4; }
get isStep5() { return this.currentStep === 5; }


get isJobPaused() {
    return !this._jobStatus?.isScheduled
        || this._jobStatus?.state === 'PAUSED'
        || this._jobStatus?.state === 'ERROR';
}
 
get jobStatusBadgeLabel() {
    if (this.isJobCalculating)         return 'Calculating';
    if (!this._jobStatus?.isScheduled) return 'Not Scheduled';
    const state = this._jobStatus?.state;
    if (state === 'PAUSED') return 'Paused';
    if (state === 'ERROR')  return 'Error';
    return 'Active';
}
 
get jobStatusBadgeClass() {
    if (this.isJobCalculating)         return 'slds-badge job-badge--running';
    if (!this._jobStatus?.isScheduled) return 'slds-badge job-badge--paused';
    const state = this._jobStatus?.state;
    if (state === 'PAUSED' || state === 'ERROR') return 'slds-badge job-badge--paused';
    return 'slds-badge job-badge--active';
}
 
get jobLastRun() {
    if (!this._jobStatus?.lastRun) return 'Never';
    return new Date(this._jobStatus.lastRun).toLocaleString();
}
 
get jobNextRun() {
    if (!this._jobStatus?.nextRun) return 'N/A';
    return new Date(this._jobStatus.nextRun).toLocaleString();
}


async handleActivateJob() {
    try {
        await scheduleJob();  // fixed version handles PAUSED → aborts + reschedules
        await refreshApex(this._jobStatusWireResult);
        this.dispatchEvent(new ShowToastEvent({
            title: 'Success', message: 'Job activated successfully.', variant: 'success'
        }));
    } catch (error) {
        this.dispatchEvent(new ShowToastEvent({
            title: 'Error', message: error?.body?.message || 'Failed to activate job.', variant: 'error'
        }));
    }
}
 
async handlePauseJob() {
    try {
        await abortJob();
        await refreshApex(this._jobStatusWireResult);
        this.dispatchEvent(new ShowToastEvent({
            title: 'Success', message: 'Job paused.', variant: 'success'
        }));
    } catch (error) {
        this.dispatchEvent(new ShowToastEvent({
            title: 'Error', message: error?.body?.message || 'Failed to pause job.', variant: 'error'
        }));
    }
}
 
async handleJobRunNow() {
    try {
        this.isJobCalculating = true;
        await runNow();
        this.dispatchEvent(new ShowToastEvent({
            title: 'Success', message: 'Metric calculation started.', variant: 'success'
        }));
        setTimeout(async () => {
            await refreshApex(this._jobStatusWireResult);
            this.isJobCalculating = false;
        }, 5000);
    } catch (error) {
        this.isJobCalculating = false;
        this.dispatchEvent(new ShowToastEvent({
            title: 'Error', message: error?.body?.message || 'Failed to run job.', variant: 'error'
        }));
    }
}

get showBackButton() {
    // Allow back on Step 5 only when not actively generating
    if (this.currentStep === 5) return !this.isGenerating;
    return this.currentStep > 1;
}
    get isNextDisabled() {
        if (this.isStep2) return !this.hasSelections;
        return false;
    }


get isSavingDataSource() { return this._isSavingDataSource; }
get isSavingTargets()    { return this._isSavingTargets; }
get targetsDefaultOpenSections() {
    return this.targetsGroupedByCategory.map(g => g.category);
}

    get stepDots() {
        return STEP_LABELS.map((label, idx) => {
            const step        = idx + 1;
            const isActive    = step === this.currentStep;
            const isCompleted = step < this.currentStep;
            return {
                step,
                label,
                sublabel: STEP_SUBLABELS[idx],
                isCompleted,
                circleCss: [
                    'stepper-circle',
                    isCompleted               ? 'stepper-circle--done'    : '',
                    isActive                  ? 'stepper-circle--active'  : '',
                    !isCompleted && !isActive ? 'stepper-circle--pending' : ''
                ].join(' ').trim(),
                connectorCss: [
                    'stepper-connector',
                    step === 1  ? 'stepper-connector--hidden' : '',
                    isCompleted ? 'stepper-connector--done'   : ''
                ].join(' ').trim(),
                labelCss: [
                    'stepper-label',
                    isActive    ? 'stepper-label--active' : '',
                    isCompleted ? 'stepper-label--done'   : ''
                ].join(' ').trim()
            };
        });
    }

handleBack() {
    if (this.currentStep > 1) {
        // Reset so Step 5 can re-trigger calculation if user comes back
        if (this.currentStep === 5) {
            this._step5Triggered = false;
            this._generateStatus = 'idle';
        }
        this.currentStep -= 1;
    }
}
handleNext() {
    if (this.currentStep === 4) {
        // Save targets before advancing — handleSaveTargets advances to step 5 on success
        this.handleSaveTargets();
        return;
    }
    if (this.currentStep < 5) this.currentStep += 1;
}
    handleIndustryChange(event) {
        this.selectedIndustry = event.target.value;
        if (this.metricsFromServer.length === 0) return;

        const updated = {};
        this.metricsFromServer.forEach(m => {
            if (this.selectedIndustry && m.industryDefaults) {
                const industries = m.industryDefaults.split(';').map(s => s.trim());
                updated[m.metricId] = industries.includes(this.selectedIndustry);
            } else {
                updated[m.metricId] = m.isDefault;
            }
        });
        this.selectedMetrics = updated;
    }

    get _visibleMetricIds() {
    if (!this.selectedIndustry) return this.metricsFromServer.map(m => m.metricId);
    return this.metricsFromServer
        .filter(m => {
            const list = m.industryDefaults
                ? m.industryDefaults.split(';').map(s => s.trim())
                : [];
            return list.includes(this.selectedIndustry);
        })
        .map(m => m.metricId);
}

get selectedCount() {
    const visible = this._visibleMetricIds;
    return visible.filter(id => this.selectedMetrics[id]).length;
}
get isStep4() { return this.currentStep === 4; }
get nextButtonLabel() {
    const labels = {
        1: 'Next → Select Metrics',
        2: 'Next → Data Source',
        3: 'Next → Set Targets',
        4: 'Next → Generate'          // ← add this line
    };
    return labels[this.currentStep] || 'Next →';
}
get userOptions() {
    return [{ label: '— No owner —', value: '' }, ...this._userList];
}

get targetsGroupedByCategory() {
    return CATEGORIES
        .map(cat => {
            const slug    = CATEGORY_META[cat]?.slug || 'default';
            const metrics = this.metricsFromServer
                .filter(m => m.category === cat && this.selectedMetrics[m.metricId])
                .map(m => {
                    const t = this.metricTargets[m.metricId] || {};
                    return {
                        ...m,
                        targetValue:      t.targetValue      != null ? t.targetValue      : '',
                        warningThreshold: t.warningThreshold != null ? t.warningThreshold : 80,
                        dangerThreshold:  t.dangerThreshold  != null ? t.dangerThreshold  : 60,
                        ownerId:          t.ownerId          || '',
                        categoryBadgeCss: 'slds-badge category-badge--' + slug,
                        metricUnit:       this._unitLabel(m.metricType)
                    };
                });
            return { category: cat, slug, metrics, hasMetrics: metrics.length > 0 };
        })
        .filter(g => g.hasMetrics);
}

get isStep5() { return this.currentStep === 5; }

get isGenerating()      { return this._generateStatus === 'generating'; }
get isGenerateDone()    { return this._generateStatus === 'done'; }
get isGenerateError()   { return this._generateStatus === 'error'; }
get isGenerateIdle()    { return this._generateStatus === 'idle'; }

get isSampleLoading()   { return this._sampleStatus === 'loading'; }
get isSampleLoaded()    { return this._sampleStatus === 'loaded'; }
get clearSampleButtonLabel() {
    return this._sampleStatus === 'clearing' ? 'Clearing…' : 'Clear Sample Data';
}
get isSampleCleared()   { return this._sampleStatus === 'cleared' || this._sampleStatus === 'idle'; }
get isSampleError()     { return this._sampleStatus === 'error'; }

get generateButtonLabel() {
    if (this._generateStatus === 'generating') return 'Calculating…';
    if (this._generateStatus === 'done')       return 'Recalculate';
    return 'Calculate Now';
}

get sampleDataButtonLabel() {
    if (this._sampleStatus === 'loading')  return 'Loading Sample Data…';
    if (this._sampleStatus === 'clearing') return 'Clearing…';
    if (this._sampleStatus === 'loaded')   return 'Sample Data Loaded';
    return 'Load Sample Data';
}

get selectedMetricCount() {
    return Object.values(this.selectedMetrics).filter(Boolean).length;
}

_unitLabel(metricType) {
    const map = {
        Currency:   '$',
        Percentage: '%',
        Number:     '#',
        Count:      '#'
    };
    return map[metricType] || '';
}

handleTargetChange(event) {
    const metricId = event.target.dataset.metricId;
    const field    = event.target.dataset.field;
    const raw      = event.target.value;
    
    // Store the raw value directly to allow free editing
    // The value will be converted to number when saved
    const value = raw === '' ? null : raw;

    this.metricTargets = {
        ...this.metricTargets,
        [metricId]: { ...this.metricTargets[metricId], [field]: value }
    };
}

handleOwnerChange(event) {
    const metricId = event.target.dataset.metricId;
    this.metricTargets = {
        ...this.metricTargets,
        [metricId]: { ...this.metricTargets[metricId], ownerId: event.target.value }
    };
}

handleApplyDefaultTargets() {
    // Create completely new metricTargets object to force reactivity
    const newMetricTargets = {};
    
    // Copy all existing metrics
    Object.keys(this.metricTargets).forEach(metricId => {
        newMetricTargets[metricId] = { ...this.metricTargets[metricId] };
    });
    
    // Update only the selected metrics' thresholds
    this.metricsFromServer
        .filter(m => this.selectedMetrics[m.metricId])
        .forEach(m => {
            if (newMetricTargets[m.metricId]) {
                newMetricTargets[m.metricId].warningThreshold = 80;
                newMetricTargets[m.metricId].dangerThreshold = 60;
            }
        });
    
    // Assign the completely new object
    this.metricTargets = newMetricTargets;
    
    this.dispatchEvent(new ShowToastEvent({
        title: 'Thresholds Reset',
        message: 'Warning and Danger thresholds have been reset to 80% and 60%',
        variant: 'success'
    }));
}

async handleSaveTargets() {
this._isSavingDataSource = true;
    // Validate thresholds before saving
const invalidMetrics = [];
const payload = this.metricsFromServer
    .filter(m => this.selectedMetrics[m.metricId])
    .map(m => {
        const t       = this.metricTargets[m.metricId] || {};
        const warn    = parseFloat(t.warningThreshold);
        const danger  = parseFloat(t.dangerThreshold);

        // Validate range
        if ((!isNaN(warn)   && (warn   < 0 || warn   > 100)) ||
            (!isNaN(danger) && (danger < 0 || danger > 100))) {
            invalidMetrics.push(m.name);
        }

        // Validate warning > danger
        if (!isNaN(warn) && !isNaN(danger) && danger >= warn) {
            invalidMetrics.push(m.name + ' (danger must be less than warning)');
        }

        return {
            metricId:         m.metricId,
            targetValue:      t.targetValue != null && t.targetValue !== '' ? parseFloat(t.targetValue) : null,
            warningThreshold: !isNaN(warn)   ? warn   : 80,
            dangerThreshold:  !isNaN(danger) ? danger : 60,
            ownerId:          t.ownerId || null
        };
    });

if (invalidMetrics.length > 0) {
    this.dispatchEvent(new ShowToastEvent({
        title:   'Invalid Thresholds',
        message: 'Please fix thresholds for: ' + invalidMetrics.join(', '),
        variant: 'error'
    }));
    return;
}

    try {
        await saveTargets({ targetsJson: JSON.stringify(payload) });
        this.dispatchEvent(new ShowToastEvent({
            title:   'Saved',
            message: 'Targets saved successfully.',
            variant: 'success'
        }));
        this.currentStep = 5;    // advance to Generate
    } catch (error) {
        this.dispatchEvent(new ShowToastEvent({
            title:   'Save Failed',
            message: error?.body?.message || 'An error occurred while saving targets.',
            variant: 'error'
        }));
    } finally {
this._isSavingDataSource = false;    }
}



get totalCount() {
    return this._visibleMetricIds.length;
}
    get hasSelections() { return this.selectedCount > 0; }

    get metricsGrouped() {
        const term = this.searchTerm.toLowerCase();

        return CATEGORIES
            .map(cat => {
                const meta = CATEGORY_META[cat];
                const metrics = this.metricsFromServer
                    .filter(m => m.category === cat)
                    .map(m => {
                        const isSelected = !!this.selectedMetrics[m.metricId];
                        const industryList = m.industryDefaults
                            ? m.industryDefaults.split(';').map(s => s.trim())
                            : [];
                        const matchesIndustry = !this.selectedIndustry
                            || industryList.includes(this.selectedIndustry);

                        const isVisible = matchesIndustry && (!term
                            || m.name.toLowerCase().includes(term)
                            || (m.sourceObject || '').toLowerCase().includes(term));
                        return {
    ...m,
    isSelected,
    isVisible,
    rowCss:      'metric-row' + (isSelected ? ' metric-row--selected' : ''),
    cardCss:     'metric-card' + (isSelected ? ' metric-card--selected' : ''),
    checkboxCss: 'card-checkbox' + (isSelected ? ' card-checkbox--checked' : '')
};
                    });

                const visibleMetrics = metrics.filter(m => m.isVisible);
                const visibleCount   = visibleMetrics.length;
                const selectedCount  = visibleMetrics.filter(m => m.isSelected).length;
                const allSelected    = visibleMetrics.length > 0 && visibleMetrics.every(m => m.isSelected);

                return {
                    category:     cat,
                    icon:         meta.icon,
                    iconWrapCss:  'category-icon-wrap category-icon-wrap--' + meta.slug,
                    colorBarCss:  'card-color-bar card-color-bar--' + meta.slug,
                    metrics,
                    total:visibleCount,
                    selectedCount,
                    isEmpty:      visibleCount === 0,
                    toggleLabel:  allSelected ? 'Deselect All' : 'Select All'
                };
            })
            .filter(g => g.total > 0);
    }

    handleCardClick(event) {
        const metricId = event.currentTarget.dataset.metricId;
        this.selectedMetrics = {
            ...this.selectedMetrics,
            [metricId]: !this.selectedMetrics[metricId]
        };
    }

    handleCategoryToggle(event) {
        const cat    = event.currentTarget.dataset.category;
        const inCat  = this.metricsFromServer.filter(m => m.category === cat);
        const allSel = inCat.every(m => this.selectedMetrics[m.metricId]);
        const updated = { ...this.selectedMetrics };
        inCat.forEach(m => { updated[m.metricId] = !allSel; });
        this.selectedMetrics = updated;
    }

    handleSelectAll() {
        const updated = {};
        this.metricsFromServer.forEach(m => { updated[m.metricId] = true; });
        this.selectedMetrics = updated;
    }

    handleSelectDefaults() {
        const updated = {};
        this.metricsFromServer.forEach(m => { updated[m.metricId] = m.isDefault; });
        this.selectedMetrics = updated;
    }

    handleClearAll() {
        const updated = {};
        this.metricsFromServer.forEach(m => { updated[m.metricId] = false; });
        this.selectedMetrics = updated;
    }

    handleSearch(event) {
        this.searchTerm = event.target.value;
    }
    get sourceObjectOptions()   { return SOURCE_OBJECT_OPTIONS; }
    get filterOperatorOptions() { return FILTER_OPERATORS; }

    get filterLogicOptions() {
        return [
            { label: 'ALL conditions must match (AND)', value: 'AND' },
            { label: 'ANY condition must match (OR)',   value: 'OR'  }
        ];
    }

    get defaultOpenSections() {
        return this.mappingGroupedByCategory.map(g => g.category);
    }

    get mappingGroupedByCategory() {
        return CATEGORIES
            .map(cat => {
                const slug    = CATEGORY_META[cat]?.slug || 'default';
                const metrics = this.metricsFromServer
                    .filter(m => m.category === cat && this.selectedMetrics[m.metricId])
                    .map(m => {
                        const map      = this.fieldMappings[m.metricId] || {};
                        const srcField = map.sourceField  || m.sourceField  || '';
                        const srcObj   = map.sourceObject || m.sourceObject || '';
                        return {
                            ...m,
                            sourceObject:       srcObj,
                            sourceField:        srcField,
                            aggregation:        map.aggregation || m.aggregation || '',
                            categoryBadgeCss:   'slds-badge category-badge--' + slug,
                            aggregationOptions: FIELD_AGGREGATION_HINTS.forField(srcField),
                            filters:            this.metricFilters[m.metricId] || [],
                            filterLogic:        this.filterLogic[m.metricId]   || 'AND',
                            fieldOptions:       this.objectFieldsCache[srcObj]  || []
                        };
                    });
                return { category: cat, slug, metrics, hasMetrics: metrics.length > 0 };
            })
            .filter(g => g.hasMetrics);
    }

    

    handleMappingChange(event) {
        const metricId = event.target.dataset.metricId;
        const field    = event.target.dataset.field;
        const value    = event.target.value;

        this.fieldMappings = {
            ...this.fieldMappings,
            [metricId]: { ...this.fieldMappings[metricId], [field]: value }
        };

        if (field === 'sourceObject' && value && !this.objectFieldsCache[value]) {
            getObjectFields({ objectName: value })
                .then(fields => {
                    this.objectFieldsCache = { ...this.objectFieldsCache, [value]: fields };
                })
                .catch(() => {
                });
        }
    }

    handleFilterLogicChange(event) {
        const metricId = event.target.dataset.metricId;
        this.filterLogic = { ...this.filterLogic, [metricId]: event.target.value };
    }

    handleAddFilter(event) {
        const metricId = event.currentTarget.dataset.metricId;
        const current  = this.metricFilters[metricId] || [];
        this.metricFilters = {
            ...this.metricFilters,
            [metricId]: [...current, { id: this._uid(), field: '', operator: '=', value: '' }]
        };
    }

    handleRemoveFilter(event) {
        const metricId = event.currentTarget.dataset.metricId;
        const filterId = event.currentTarget.dataset.filterId;
        const current  = this.metricFilters[metricId] || [];
        this.metricFilters = {
            ...this.metricFilters,
            [metricId]: current.filter(f => f.id !== filterId)
        };
    }

    handleFilterChange(event) {
        const metricId = event.target.dataset.metricId;
        const filterId = event.target.dataset.filterId;
        const field    = event.target.dataset.field;
        const value    = event.target.value;
        const current  = this.metricFilters[metricId] || [];
        this.metricFilters = {
            ...this.metricFilters,
            [metricId]: current.map(f => f.id === filterId ? { ...f, [field]: value } : f)
        };
    }

    async handleSaveDataSource() {
this._isSavingDataSource = true;
        const payload = this.metricsFromServer
            .filter(m => this.selectedMetrics[m.metricId])
            .map(m => {
                const map     = this.fieldMappings[m.metricId] || {};
                const filters = this.metricFilters[m.metricId] || [];
                const logic   = this.filterLogic[m.metricId]   || 'AND';

                const conditions = filters
                    .filter(f => f.field && f.value)
                    .map(f => ({ field: f.field, operator: f.operator, value: f.value }));

                const filterJson = JSON.stringify({ logic, conditions });

                return {
                    metricId:     m.metricId,
                    sourceObject: map.sourceObject || m.sourceObject || '',
                    sourceField:  map.sourceField  || m.sourceField  || '',
                    aggregation:  map.aggregation  || m.aggregation  || '',
                    filterJson,
                    industry:     this.selectedIndustry 
                };
            });

        try {
            await saveDataSource({ metricsJson: JSON.stringify(payload) });
            this.dispatchEvent(new ShowToastEvent({
                title:   'Saved',
                message: 'Data Source configuration saved.',
                variant: 'success'
            }));
        } catch (error) {
            this.dispatchEvent(new ShowToastEvent({
                title:   'Save Failed',
                message: error?.body?.message || 'An error occurred.',
                variant: 'error'
            }));
        } finally {
this._isSavingDataSource = false;        }
    }

   handleOpenCreateModal() {
    this[NavigationMixin.Navigate]({
        type: 'standard__objectPage',
        attributes: {
            objectApiName: 'Dashboard_Metric__c',
            actionName: 'new'
        },
        state: {
            useRecordTypeCheck: 'true',
            defaultFieldValues: this.selectedIndustry
                ? `Industry__c=${encodeURIComponent(this.selectedIndustry)}`
                : ''
        }
    });
}

handleMetricCreated() {
    refreshApex(this._wiredMetricsResult);
}

// Called automatically when the component renders Step 5
// (invoke from connectedCallback or a getter — see note below)

_step5Triggered = false;

renderedCallback() {
    if (this.currentStep === 5 && !this._step5Triggered) {
        this._step5Triggered = true;          // sync — blocks all subsequent calls
        this.handleGenerateDashboard();
    }
}

// Remove handleStep5Entered entirely — it's no longer needed

async handleGenerateDashboard() {
    this._generateStatus = 'generating';
    this._generateError  = '';
    try {
        // Step 1: Trigger immediate metric calculation
        await generateDashboard();
        
        // Step 2: Poll until Weekly_Entry__c records appear (max ~30 s)
        await this._pollForData(15, 2000);
        
        // Step 3: Schedule recurring job for automatic refresh
        try {
            await scheduleJob();
        } catch (scheduleError) {
            // Log but don't fail if job is already scheduled
            console.log('Schedule job result:', scheduleError?.body?.message || 'Job may already be scheduled');
        }
        
        this._generateStatus = 'done';
        this.dispatchEvent(new ShowToastEvent({
            title:   'Dashboard Ready',
            message: 'Your metrics have been calculated and automatic refresh has been scheduled.',
            variant: 'success'
        }));
    } catch (error) {
        this._generateStatus = 'error';
        this._generateError  = error?.body?.message || 'Calculation failed. Please try again.';
    }
}

async _pollForData(maxAttempts, intervalMs) {
    for (let i = 0; i < maxAttempts; i++) {
        await new Promise(resolve => setTimeout(resolve, intervalMs));
        try {
            const ready = await hasCurrentWeekData();
            if (ready) return;
        } catch (_) { /* ignore poll errors */ }
    }
    // Resolve anyway — queueable may still be running; dashboard will show data when it finishes
}

async handleLoadSampleData() {
    this._sampleStatus = 'loading';
    this._sampleError  = '';
    try {
        await loadSampleData();
        this._sampleStatus   = 'loaded';
        this._hasSampleData  = true;
        this.dispatchEvent(new ShowToastEvent({
            title:   'Sample Data Loaded',
            message: '8 weeks of demo data added to your dashboard.',
            variant: 'success'
        }));
    } catch (error) {
        this._sampleStatus = 'error';
        this._sampleError  = error?.body?.message || 'Could not load sample data.';
    }
}

async handleClearSampleData() {
    this._sampleStatus = 'clearing';
    this._sampleError  = '';
    try {
        await clearSampleData();
        this._sampleStatus  = 'cleared';
        this._hasSampleData = false;
        this.dispatchEvent(new ShowToastEvent({
            title:   'Sample Data Cleared',
            message: 'All demo records have been removed.',
            variant: 'success'
        }));
    } catch (error) {
        this._sampleStatus = 'error';
        this._sampleError  = error?.body?.message || 'Could not clear sample data.';
    }
}

handleGoToDashboard() {
    this[NavigationMixin.Navigate]({
        type: 'standard__navItemPage',
        attributes: { apiName: 'CEO_Dashboard' }
    }, true);  // true = open in new tab
}



}