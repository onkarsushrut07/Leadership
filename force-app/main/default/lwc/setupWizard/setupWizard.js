import { LightningElement, track } from 'lwc';

// ─────────────────────────────────────────────────────────────────
//  CONSTANTS
// ─────────────────────────────────────────────────────────────────
const STEP_LABELS    = ['Welcome', 'Select Metrics', 'Field Mapping', 'Set Targets', 'Generate'];
const STEP_SUBLABELS = ['Overview', 'Choose KPIs', 'Map Fields', 'Set Goals', 'Go Live'];

const METRICS_LIBRARY = [
    // ── REVENUE ──────────────────────────────────────────────────
    {
        category: 'Revenue', apiName: 'Total_Revenue_MTD',
        name: 'Total Revenue (MTD)',
        description: 'SUM of Amount on Closed Won opportunities this month.',
        sourceObject: 'Opportunity', sourceField: 'Amount',
        aggregation: 'SUM',
        filterCriteria: "StageName = 'Closed Won' AND CloseDate = THIS_MONTH",
        isDefault: true
    },
    {
        category: 'Revenue', apiName: 'Revenue_vs_Target',
        name: 'Revenue vs. Target',
        description: 'Closed Won Amount this month compared to your monthly revenue target.',
        sourceObject: 'Opportunity', sourceField: 'Amount',
        aggregation: 'SUM',
        filterCriteria: "StageName = 'Closed Won' AND CloseDate = THIS_MONTH",
        isDefault: true
    },
    {
        category: 'Revenue', apiName: 'Average_Deal_Size',
        name: 'Average Deal Size',
        description: 'Average Amount across all Closed Won opportunities.',
        sourceObject: 'Opportunity', sourceField: 'Amount',
        aggregation: 'AVG',
        filterCriteria: "StageName = 'Closed Won'",
        isDefault: true
    },
    {
        category: 'Revenue', apiName: 'Revenue_by_Product_Line',
        name: 'Revenue by Product Line',
        description: 'SUM of Amount on Closed Won opps grouped by Product Family.',
        sourceObject: 'Opportunity', sourceField: 'Amount',
        aggregation: 'SUM',
        filterCriteria: "StageName = 'Closed Won' AND CloseDate = THIS_MONTH",
        isDefault: false
    },
    // ── PIPELINE ─────────────────────────────────────────────────
    {
        category: 'Pipeline', apiName: 'Total_Pipeline_Value',
        name: 'Total Pipeline Value',
        description: 'SUM of Amount across all open opportunities.',
        sourceObject: 'Opportunity', sourceField: 'Amount',
        aggregation: 'SUM',
        filterCriteria: 'IsClosed = false',
        isDefault: true
    },
    {
        category: 'Pipeline', apiName: 'Pipeline_Coverage_Ratio',
        name: 'Pipeline Coverage Ratio',
        description: 'Total Pipeline divided by Quota. Target is 3:1.',
        sourceObject: 'Opportunity', sourceField: 'Amount',
        aggregation: 'RATIO',
        filterCriteria: 'IsClosed = false',
        isDefault: true
    },
    {
        category: 'Pipeline', apiName: 'New_Opportunities_This_Week',
        name: 'New Opportunities This Week',
        description: 'COUNT of Opportunities created this calendar week.',
        sourceObject: 'Opportunity', sourceField: 'Id',
        aggregation: 'COUNT',
        filterCriteria: 'CreatedDate = THIS_WEEK',
        isDefault: true
    },
    {
        category: 'Pipeline', apiName: 'Deals_in_Negotiation',
        name: 'Deals in Negotiation',
        description: "COUNT of open Opportunities in the 'Negotiation/Review' stage.",
        sourceObject: 'Opportunity', sourceField: 'Id',
        aggregation: 'COUNT',
        filterCriteria: "StageName = 'Negotiation/Review' AND IsClosed = false",
        isDefault: false
    },
    {
        category: 'Pipeline', apiName: 'Stalled_Deals_Count',
        name: 'Stalled Deals Count',
        description: 'COUNT of open Opportunities with no stage change in 14+ days.',
        sourceObject: 'Opportunity', sourceField: 'Id',
        aggregation: 'COUNT',
        filterCriteria: 'IsClosed = false',
        isDefault: false
    },
    // ── CONVERSION ───────────────────────────────────────────────
    {
        category: 'Conversion', apiName: 'Win_Rate',
        name: 'Win Rate',
        description: 'Closed Won / (Closed Won + Closed Lost) as a percentage.',
        sourceObject: 'Opportunity', sourceField: 'Id',
        aggregation: 'WIN_RATE',
        filterCriteria: 'IsClosed = true',
        isDefault: true
    },
    {
        category: 'Conversion', apiName: 'Average_Days_to_Close',
        name: 'Average Days to Close',
        description: 'Average days from Created Date to Close Date on Closed Won opps.',
        sourceObject: 'Opportunity', sourceField: 'Id',
        aggregation: 'AVG_DAYS',
        filterCriteria: "StageName = 'Closed Won'",
        isDefault: true
    },
    {
        category: 'Conversion', apiName: 'Lead_Conversion_Rate',
        name: 'Lead Conversion Rate',
        description: 'Converted Leads / Total Leads as a percentage.',
        sourceObject: 'Lead', sourceField: 'Id',
        aggregation: 'CONVERSION_RATE',
        filterCriteria: 'CreatedDate = THIS_MONTH',
        isDefault: true
    },
    {
        category: 'Conversion', apiName: 'Quote_to_Close_Ratio',
        name: 'Quote-to-Close Ratio',
        description: 'Closed Won opportunities with Quotes divided by total Quoted opps.',
        sourceObject: 'Opportunity', sourceField: 'Id',
        aggregation: 'QUOTE_RATIO',
        filterCriteria: 'IsClosed = true',
        isDefault: false
    },
    // ── ACTIVITY ─────────────────────────────────────────────────
    {
        category: 'Activity', apiName: 'Tasks_Completed_This_Week',
        name: 'Tasks Completed This Week',
        description: "COUNT of Tasks with Status = 'Completed' this week.",
        sourceObject: 'Task', sourceField: 'Id',
        aggregation: 'COUNT',
        filterCriteria: "Status = 'Completed' AND ActivityDate = THIS_WEEK",
        isDefault: true
    },
    {
        category: 'Activity', apiName: 'Meetings_Held_This_Week',
        name: 'Meetings Held This Week',
        description: 'COUNT of completed Events (meetings) this week.',
        sourceObject: 'Event', sourceField: 'Id',
        aggregation: 'COUNT',
        filterCriteria: 'ActivityDate = THIS_WEEK AND EndDateTime <= NOW',
        isDefault: true
    },
    {
        category: 'Activity', apiName: 'Emails_Sent_This_Week',
        name: 'Emails Sent This Week',
        description: 'COUNT of outbound EmailMessage records sent this week.',
        sourceObject: 'EmailMessage', sourceField: 'Id',
        aggregation: 'COUNT',
        filterCriteria: 'Incoming = false AND MessageDate = THIS_WEEK',
        isDefault: false
    },
    {
        category: 'Activity', apiName: 'Overdue_Tasks',
        name: 'Overdue Tasks',
        description: 'COUNT of open Tasks with an ActivityDate in the past. Lower is better.',
        sourceObject: 'Task', sourceField: 'Id',
        aggregation: 'COUNT',
        filterCriteria: "Status != 'Completed' AND ActivityDate < TODAY",
        isDefault: true
    },
    {
        category: 'Activity', apiName: 'Contacts_Added_This_Week',
        name: 'Contacts Added This Week',
        description: 'COUNT of new Contact records created this week.',
        sourceObject: 'Contact', sourceField: 'Id',
        aggregation: 'COUNT',
        filterCriteria: 'CreatedDate = THIS_WEEK',
        isDefault: false
    }
];

const CATEGORY_META = {
    Revenue:    { icon: 'utility:moneybag',    slug: 'revenue'    },
    Pipeline:   { icon: 'utility:opportunity', slug: 'pipeline'   },
    Conversion: { icon: 'utility:chart',       slug: 'conversion' },
    Activity:   { icon: 'utility:activity',    slug: 'activity'   }
};

const SOURCE_OBJECT_OPTIONS = [
    { label: 'Opportunity',  value: 'Opportunity'  },
    { label: 'Lead',         value: 'Lead'         },
    { label: 'Contact',      value: 'Contact'      },
    { label: 'Account',      value: 'Account'      },
    { label: 'Task',         value: 'Task'         },
    { label: 'Event',        value: 'Event'        },
    { label: 'EmailMessage', value: 'EmailMessage' }
];

const AGGREGATION_OPTIONS = [
    { label: 'COUNT',               value: 'COUNT'           },
    { label: 'SUM',                 value: 'SUM'             },
    { label: 'AVG',                 value: 'AVG'             },
    { label: 'Win Rate (%)',         value: 'WIN_RATE'        },
    { label: 'Conversion Rate (%)',  value: 'CONVERSION_RATE' },
    { label: 'Avg Days to Close',   value: 'AVG_DAYS'        },
    { label: 'Pipeline Ratio',      value: 'RATIO'           },
    { label: 'Quote Ratio (%)',      value: 'QUOTE_RATIO'     }
];

// ─────────────────────────────────────────────────────────────────
export default class Ceo_SetupWizard extends LightningElement {

    // ── Shared ───────────────────────────────────────────────────
    @track currentStep = 1;

    // ── Step 2 ───────────────────────────────────────────────────
    @track selectedMetrics = {};
    @track searchTerm = '';

    // ── Step 3 ───────────────────────────────────────────────────
    @track fieldMappings = {};

    // ── Lifecycle ─────────────────────────────────────────────────
    connectedCallback() {
        const selections = {};
        const mappings   = {};
        METRICS_LIBRARY.forEach(m => {
            selections[m.apiName] = m.isDefault;
            mappings[m.apiName]   = {
                sourceObject:  m.sourceObject,
                sourceField:   m.sourceField,
                aggregation:   m.aggregation,
                filterCriteria: m.filterCriteria
            };
        });
        this.selectedMetrics = selections;
        this.fieldMappings   = mappings;
    }

    // ════════════════════════════════════════════════════════════
    //  SHARED — Stepper & Navigation
    // ════════════════════════════════════════════════════════════
    get isStep1() { return this.currentStep === 1; }
    get isStep2() { return this.currentStep === 2; }
    get isStep3() { return this.currentStep === 3; }

    get showBackButton() { return this.currentStep > 1; }

    get nextButtonLabel() {
        return {
            1: 'Next → Select Metrics',
            2: 'Next → Field Mapping',
            3: 'Next → Set Targets'
        }[this.currentStep] || 'Next →';
    }

    get isNextDisabled() {
        if (this.isStep2) return !this.hasSelections;
        return false;
    }

    get stepDots() {
        return STEP_LABELS.map((label, idx) => {
            const step        = idx + 1;
            const isActive    = step === this.currentStep;
            const isCompleted = step < this.currentStep;
            return {
                step, label,
                sublabel:     STEP_SUBLABELS[idx],
                isCompleted,
                circleCss:    `stepper-circle ${isCompleted ? 'stepper-circle--done' : ''} ${isActive ? 'stepper-circle--active' : ''} ${!isCompleted && !isActive ? 'stepper-circle--pending' : ''}`,
                connectorCss: `stepper-connector ${step === 1 ? 'stepper-connector--hidden' : ''} ${isCompleted ? 'stepper-connector--done' : ''}`,
                labelCss:     `stepper-label ${isActive ? 'stepper-label--active' : ''} ${isCompleted ? 'stepper-label--done' : ''}`
            };
        });
    }

    handleBack() { if (this.currentStep > 1) this.currentStep -= 1; }
    handleNext() { if (this.currentStep < 5) this.currentStep += 1; }

    // ════════════════════════════════════════════════════════════
    //  STEP 2 — Select Metrics
    // ════════════════════════════════════════════════════════════
    get selectedCount() {
        return Object.values(this.selectedMetrics).filter(Boolean).length;
    }
    get hasSelections() { return this.selectedCount > 0; }

    get metricsGrouped() {
        const term = this.searchTerm.toLowerCase();
        return ['Revenue', 'Pipeline', 'Conversion', 'Activity'].map(cat => {
            const meta    = CATEGORY_META[cat];
            const metrics = METRICS_LIBRARY
                .filter(m => m.category === cat)
                .map(m => {
                    const isSelected = !!this.selectedMetrics[m.apiName];
                    const isVisible  = !term
                        || m.name.toLowerCase().includes(term)
                        || m.description.toLowerCase().includes(term);
                    return {
                        ...m, isSelected, isVisible,
                        cardCss:     `metric-card ${isSelected ? 'metric-card--selected' : ''}`,
                        checkboxCss: `card-checkbox ${isSelected ? 'card-checkbox--checked' : ''}`
                    };
                });
            const visibleMetrics = metrics.filter(m => m.isVisible);
            const selectedCount  = metrics.filter(m => m.isSelected).length;
            return {
                category: cat, icon: meta.icon,
                iconWrapCss:  `category-icon-wrap category-icon-wrap--${meta.slug}`,
                colorBarCss:  `card-color-bar card-color-bar--${meta.slug}`,
                metrics, total: metrics.length, selectedCount,
                isEmpty:      visibleMetrics.length === 0,
                toggleLabel:  metrics.every(m => m.isSelected) ? 'Deselect All' : 'Select All'
            };
        });
    }

    handleCardClick(event) {
        const apiName = event.currentTarget.dataset.apiName;
        const updated = { ...this.selectedMetrics };
        updated[apiName] = !updated[apiName];
        this.selectedMetrics = updated;
    }

    handleCategoryToggle(event) {
        const cat        = event.currentTarget.dataset.category;
        const catMetrics = METRICS_LIBRARY.filter(m => m.category === cat);
        const allSel     = catMetrics.every(m => this.selectedMetrics[m.apiName]);
        const updated    = { ...this.selectedMetrics };
        catMetrics.forEach(m => { updated[m.apiName] = !allSel; });
        this.selectedMetrics = updated;
    }

    handleSelectAll() {
        const updated = {};
        METRICS_LIBRARY.forEach(m => { updated[m.apiName] = true; });
        this.selectedMetrics = updated;
    }

    handleSelectDefaults() {
        const updated = {};
        METRICS_LIBRARY.forEach(m => { updated[m.apiName] = m.isDefault; });
        this.selectedMetrics = updated;
    }

    handleClearAll() {
        const updated = {};
        METRICS_LIBRARY.forEach(m => { updated[m.apiName] = false; });
        this.selectedMetrics = updated;
    }

    handleSearch(event) { this.searchTerm = event.target.value; }

    // ════════════════════════════════════════════════════════════
    //  STEP 3 — Field Mapping
    // ════════════════════════════════════════════════════════════
    get sourceObjectOptions()  { return SOURCE_OBJECT_OPTIONS; }
    get aggregationOptions()   { return AGGREGATION_OPTIONS; }

    // Keep all accordion sections open by default
    get allCategorySlugs() {
        return ['Revenue', 'Pipeline', 'Conversion', 'Activity'];
    }

    // Only the selected metrics, grouped by category for display
    get mappingGrouped() {
        return ['Revenue', 'Pipeline', 'Conversion', 'Activity']
            .map(cat => {
                const meta    = CATEGORY_META[cat];
                const metrics = METRICS_LIBRARY
                    .filter(m => m.category === cat && this.selectedMetrics[m.apiName])
                    .map(m => ({
                        ...m,
                        ...this.fieldMappings[m.apiName],
                        categorySlug: meta.slug
                    }));
                return {
                    category:    cat,
                    slug:        meta.slug,
                    catBadgeCss: `cat-badge cat-badge--${meta.slug}`,
                    metrics
                };
            })
            .filter(g => g.metrics.length > 0);
    }

    handleMappingChange(event) {
        const apiName = event.target.dataset.apiName;
        const field   = event.target.dataset.field;
        const value   = event.target.value;
        const updated = { ...this.fieldMappings };
        updated[apiName] = { ...updated[apiName], [field]: value };
        this.fieldMappings = updated;
    }

    handleResetMapping(event) {
        const apiName  = event.currentTarget.dataset.apiName;
        const original = METRICS_LIBRARY.find(m => m.apiName === apiName);
        if (!original) return;
        const updated  = { ...this.fieldMappings };
        updated[apiName] = {
            sourceObject:   original.sourceObject,
            sourceField:    original.sourceField,
            aggregation:    original.aggregation,
            filterCriteria: original.filterCriteria
        };
        this.fieldMappings = updated;
    }
}