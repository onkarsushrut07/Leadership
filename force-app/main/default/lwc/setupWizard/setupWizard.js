import { LightningElement, track } from 'lwc';


const STEP_LABELS    = ['Welcome', 'Select Metrics', 'Field Mapping', 'Set Targets', 'Generate'];
const STEP_SUBLABELS = ['Overview', 'Choose KPIs', 'Map Fields', 'Set Goals', 'Go Live'];

const METRICS_LIBRARY = [
    {
        category: 'Revenue', apiName: 'Total_Revenue_MTD',
        name: 'Total Revenue (MTD)',
        description: 'SUM of Amount on Closed Won opportunities this month.',
        sourceObject: 'Opportunity', aggregation: 'SUM', isDefault: true
    },
    {
        category: 'Revenue', apiName: 'Revenue_vs_Target',
        name: 'Revenue vs. Target',
        description: 'Closed Won Amount this month compared to your monthly revenue target.',
        sourceObject: 'Opportunity', aggregation: 'SUM', isDefault: true
    },
    {
        category: 'Revenue', apiName: 'Average_Deal_Size',
        name: 'Average Deal Size',
        description: 'Average Amount across all Closed Won opportunities.',
        sourceObject: 'Opportunity', aggregation: 'AVG', isDefault: true
    },
    {
        category: 'Revenue', apiName: 'Revenue_by_Product_Line',
        name: 'Revenue by Product Line',
        description: 'SUM of Amount on Closed Won opps grouped by Product Family.',
        sourceObject: 'Opportunity', aggregation: 'SUM by Product', isDefault: false
    },
    {
        category: 'Pipeline', apiName: 'Total_Pipeline_Value',
        name: 'Total Pipeline Value',
        description: 'SUM of Amount across all open opportunities.',
        sourceObject: 'Opportunity', aggregation: 'SUM', isDefault: true
    },
    {
        category: 'Pipeline', apiName: 'Pipeline_Coverage_Ratio',
        name: 'Pipeline Coverage Ratio',
        description: 'Total Pipeline divided by Quota. Target is 3:1.',
        sourceObject: 'Opportunity', aggregation: 'RATIO', isDefault: true
    },
    {
        category: 'Pipeline', apiName: 'New_Opportunities_This_Week',
        name: 'New Opportunities This Week',
        description: 'COUNT of Opportunities created this calendar week.',
        sourceObject: 'Opportunity', aggregation: 'COUNT', isDefault: true
    },
    {
        category: 'Pipeline', apiName: 'Deals_in_Negotiation',
        name: 'Deals in Negotiation',
        description: "COUNT of open Opportunities in the 'Negotiation/Review' stage.",
        sourceObject: 'Opportunity', aggregation: 'COUNT', isDefault: false
    },
    {
        category: 'Pipeline', apiName: 'Stalled_Deals_Count',
        name: 'Stalled Deals Count',
        description: 'COUNT of open Opportunities with no stage change in 14+ days.',
        sourceObject: 'Opportunity', aggregation: 'COUNT', isDefault: false
    },
    {
        category: 'Conversion', apiName: 'Win_Rate',
        name: 'Win Rate',
        description: 'Closed Won / (Closed Won + Closed Lost) as a percentage.',
        sourceObject: 'Opportunity', aggregation: 'WIN RATE %', isDefault: true
    },
    {
        category: 'Conversion', apiName: 'Average_Days_to_Close',
        name: 'Average Days to Close',
        description: 'Average days from Created Date to Close Date on Closed Won opps.',
        sourceObject: 'Opportunity', aggregation: 'AVG DAYS', isDefault: true
    },
    {
        category: 'Conversion', apiName: 'Lead_Conversion_Rate',
        name: 'Lead Conversion Rate',
        description: 'Converted Leads / Total Leads as a percentage.',
        sourceObject: 'Lead', aggregation: 'RATE %', isDefault: true
    },
    {
        category: 'Conversion', apiName: 'Quote_to_Close_Ratio',
        name: 'Quote-to-Close Ratio',
        description: 'Closed Won opportunities with Quotes divided by total Quoted opps.',
        sourceObject: 'Opportunity', aggregation: 'RATIO %', isDefault: false
    },
    {
        category: 'Activity', apiName: 'Tasks_Completed_This_Week',
        name: 'Tasks Completed This Week',
        description: "COUNT of Tasks with Status = 'Completed' this week.",
        sourceObject: 'Task', aggregation: 'COUNT', isDefault: true
    },
    {
        category: 'Activity', apiName: 'Meetings_Held_This_Week',
        name: 'Meetings Held This Week',
        description: 'COUNT of completed Events (meetings) this week.',
        sourceObject: 'Event', aggregation: 'COUNT', isDefault: true
    },
    {
        category: 'Activity', apiName: 'Emails_Sent_This_Week',
        name: 'Emails Sent This Week',
        description: 'COUNT of outbound EmailMessage records sent this week.',
        sourceObject: 'EmailMessage', aggregation: 'COUNT', isDefault: false
    },
    {
        category: 'Activity', apiName: 'Overdue_Tasks',
        name: 'Overdue Tasks',
        description: 'COUNT of open Tasks with an ActivityDate in the past. Lower is better.',
        sourceObject: 'Task', aggregation: 'COUNT', isDefault: true
    },
    {
        category: 'Activity', apiName: 'Contacts_Added_This_Week',
        name: 'Contacts Added This Week',
        description: 'COUNT of new Contact records created this week.',
        sourceObject: 'Contact', aggregation: 'COUNT', isDefault: false
    }
];

const CATEGORY_META = {
    Revenue:    { icon: 'utility:moneybag',    slug: 'revenue'    },
    Pipeline:   { icon: 'utility:opportunity', slug: 'pipeline'   },
    Conversion: { icon: 'utility:chart',       slug: 'conversion' },
    Activity:   { icon: 'utility:activity',    slug: 'activity'   }
};

export default class Ceo_SetupWizard extends LightningElement {

    @track currentStep = 1;

    @track selectedMetrics = {};
    @track searchTerm = '';

    connectedCallback() {
        const initial = {};
        METRICS_LIBRARY.forEach(m => { initial[m.apiName] = m.isDefault; });
        this.selectedMetrics = initial;
    }


    get isStep1() { return this.currentStep === 1; }
    get isStep2() { return this.currentStep === 2; }

    get showBackButton() { return this.currentStep > 1; }

    get nextButtonLabel() {
        const labels = {
            1: 'Next → Select Metrics',
            2: 'Next → Field Mapping'
        };
        return labels[this.currentStep] || 'Next →';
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

    handleBack() {
        if (this.currentStep > 1) this.currentStep -= 1;
    }

    handleNext() {
        if (this.currentStep < 5) this.currentStep += 1;
    }

    //  STEP 2 — Select Metrics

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
                        ...m,
                        isSelected,
                        isVisible,
                        cardCss: 'metric-card',
                        checkboxCss: 'card-checkbox'
                    };
                })

            const visibleMetrics = metrics.filter(m => m.isVisible);
            const selectedCount  = metrics.filter(m => m.isSelected).length;
            const allSelected    = metrics.every(m => m.isSelected);

            return {
                category:       cat,
                icon:           meta.icon,
                iconWrapCss:    `category-icon-wrap category-icon-wrap--${meta.slug}`,
                colorBarCss:    `card-color-bar card-color-bar--${meta.slug}`,
                metrics,
                total:          metrics.length,
                selectedCount,
                isEmpty:        visibleMetrics.length === 0,
                toggleLabel:    allSelected ? 'Deselect All' : 'Select All'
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

    handleSearch(event) {
        this.searchTerm = event.target.value;
    }
}