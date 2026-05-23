import { LightningElement, api, track, wire } from 'lwc';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import { refreshApex } from '@salesforce/apex';
import getCategories  from '@salesforce/apex/dashboardController.getCategories';
import createMetric   from '@salesforce/apex/dashboardController.createMetric';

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

const METRIC_TYPE_OPTIONS = [
    { label: 'Currency', value: 'Currency' },
    { label: 'Number',   value: 'Number'   },
    { label: 'Percent',  value: 'Percent'  },
    { label: 'Count',    value: 'Count'    }
];

const EMPTY_METRIC = {
    name:         '',
    categoryId:   '',
    sourceObject: '',
    sourceField:  '',
    aggregation:  '',
    metricType:   '',
    targetValue:  null,
    sortOrder:    null,
    industry:     '',
    isDefault:    false
};

export default class CreateMetricModal extends LightningElement {

    // Passed in from wizard — pre-populates Industry field
    @api selectedIndustry = '';

    @track isOpen    = false;
    @track isSaving  = false;
    @track errorMessage = null;
    @track metric    = { ...EMPTY_METRIC };
    @track categoryOptions = [];

    _wiredCategoriesResult;

    @wire(getCategories)
    wiredCategories(result) {
        this._wiredCategoriesResult = result;
        const { data, error } = result;
        if (data) {
            this.categoryOptions = data.map(c => ({ label: c.name, value: c.id }));
        } else if (error) {
            console.error('Failed to load categories:', error?.body?.message);
        }
    }

    get sourceObjectOptions()  { return SOURCE_OBJECT_OPTIONS; }
    get aggregationOptions()   { return AGGREGATION_OPTIONS; }
    get metricTypeOptions()    { return METRIC_TYPE_OPTIONS; }

    // ── Public API ────────────────────────────────────────────────

    @api
    open() {
        this.metric = { ...EMPTY_METRIC, industry: this.selectedIndustry };
        this.errorMessage = null;
        this.isOpen = true;
    }

    // ── Handlers ─────────────────────────────────────────────────

    handleFieldChange(event) {
        const field = event.target.dataset.field;
        const value = event.target.type === 'number'
            ? parseFloat(event.target.value)
            : event.target.value;
        this.metric = { ...this.metric, [field]: value };
    }

    handleToggleChange(event) {
        const field = event.target.dataset.field;
        this.metric = { ...this.metric, [field]: event.target.checked };
    }

    handleCancel() {
        this.isOpen = false;
        this.errorMessage = null;
    }

    async handleSave() {
        // Basic validation
        if (!this.metric.name || !this.metric.categoryId ||
            !this.metric.sourceObject || !this.metric.sourceField ||
            !this.metric.aggregation) {
            this.errorMessage = 'Please fill in all required fields (marked with *).';
            return;
        }

        this.isSaving = true;
        this.errorMessage = null;

        try {
            const newRecord = await createMetric({
                metricJson: JSON.stringify(this.metric)
            });

            this.dispatchEvent(new ShowToastEvent({
                title:   'Metric Created',
                message: `"${this.metric.name}" has been added successfully.`,
                variant: 'success'
            }));

            // Notify parent wizard to refresh its metric list
            this.dispatchEvent(new CustomEvent('metriccreated', {
                detail: { metricId: newRecord }
            }));

            this.isOpen = false;

        } catch (error) {
            this.errorMessage = error?.body?.message || 'An unexpected error occurred.';
        } finally {
            this.isSaving = false;
        }
    }
}