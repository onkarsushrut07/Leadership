import { LightningElement, track, wire, api } from 'lwc';
import { ShowToastEvent }    from 'lightning/platformShowToastEvent';
import { refreshApex }       from '@salesforce/apex';
import getDashboardData      from '@salesforce/apex/dashboardController.getDashboardData';
import getJobStatus          from '@salesforce/apex/JobManagementService.getJobStatus';
import isJobRunning          from '@salesforce/apex/JobManagementService.isJobRunning';
import scheduleJob           from '@salesforce/apex/JobManagementService.scheduleJob';
import abortJob              from '@salesforce/apex/JobManagementService.abortJob';
import runNow                from '@salesforce/apex/JobManagementService.runNow';

const CATEGORIES = ['Revenue', 'Pipeline', 'Conversion', 'Activity'];

export default class DashboardHome extends LightningElement {

    @api title;

    @track entries        = [];
    @track jobStatus      = null;
    @track isCalculating  = false;
    @track error          = null;

    _dashboardWireResult;
    _jobStatusWireResult;
    _refreshInterval;

    // ── Lifecycle ────────────────────────────────────────────────
    connectedCallback() {
        this.checkIfJobRunning();
        // Poll job status every 30 seconds
        this._refreshInterval = setInterval(() => {
            this.checkIfJobRunning();
            refreshApex(this._jobStatusWireResult);
        }, 30000);
    }

    disconnectedCallback() {
        if (this._refreshInterval) clearInterval(this._refreshInterval);
    }

    // // ── Wire — Weekly_Entry__c data ──────────────────────────────
    // @wire(getDashboardData)
    // wiredDashboard(result) {
    //     this._dashboardWireResult = result;
    //     const { data, error } = result;
    //     if (data) {
    //         this.entries = data;
    //         this.error   = null;
    //     } else if (error) {
    //         this.error = error?.body?.message || 'Failed to load dashboard data.';
    //     }
    // }

    connectedCallback() {
    this.loadDashboardData();
    this.checkIfJobRunning();
    this._refreshInterval = setInterval(() => {
        this.loadDashboardData();
        this.checkIfJobRunning();
    }, 30000);
}

async loadDashboardData() {
    try {
        const data = await getDashboardData();
        this.entries = data;
        this.error = null;
    } catch (err) {
        this.error = err?.body?.message || 'Failed to load dashboard data.';
    }
}

    // ── Wire — Scheduled job status ──────────────────────────────
    @wire(getJobStatus)
    wiredJobStatus(result) {
        this._jobStatusWireResult = result;
        if (result.data)  this.jobStatus = result.data;
    }

    async checkIfJobRunning() {
        try { this.isCalculating = await isJobRunning(); } catch (_) {}
    }

    // ── Grouped metrics for template ─────────────────────────────
    get metricsGrouped() {
        return CATEGORIES
            .map(cat => ({
                category: cat,
                metrics: this.entries
                    .filter(e => e.category === cat)
                    .map(e => this._enrich(e))
            }))
            .filter(g => g.metrics.length > 0);
    }

    _enrich(e) {
    const rag = (e.ragStatus || 'Green').toLowerCase();

    const trendIcon  = e.trend === 'up'   ? 'utility:arrowup'
                     : e.trend === 'down' ? 'utility:arrowdown'
                     : 'utility:dash';
    const trendClass = 'trend-indicator trend-' + (e.trend || 'flat');

    const currentValue = this._fmt(e.currentValue, e.metricType);
    // const targetValue  = e.targetValue != null ? this._fmt(e.targetValue, e.metricType) : '';
    const targetValue = e.targetValue != null ? this._fmt(e.targetValue, e.metricType) : '';


    return {
        ...e,
        name:e.metricName,        // ← ADD: HTML uses {metric.name}
        metricName:e.metricName,
        currentValue,
        targetValue,
        trendIcon,
        trendClass,
        cardClass:       'metric-card metric-card--' + rag,
        statusIconClass: 'status-icon status-icon--' + rag
    };
}

    _fmt(val, type) {
        if (val == null) return '—';
        if (type === 'Currency') {
            if (val >= 1000000) return '$' + (val / 1000000).toFixed(1) + 'M';
            if (val >= 1000)    return '$' + (val / 1000).toFixed(1) + 'K';
            return '$' + val.toFixed(0);
        }
        if (type === 'Percent') return val.toFixed(1) + '%';
        if (val >= 1000000)     return (val / 1000000).toFixed(1) + 'M';
        if (val >= 1000)        return (val / 1000).toFixed(1) + 'K';
        return parseFloat(val.toFixed(2)).toString();
    }

    // ── Job management getters ────────────────────────────────────
    get isJobScheduled()  { return this.jobStatus?.isScheduled === true; }
    get isJobPaused()     { return !this.isJobScheduled || this.jobStatus?.state === 'PAUSED'; }
    get lastRun()         { return this.jobStatus?.lastRun  ? new Date(this.jobStatus.lastRun).toLocaleString()  : 'Never'; }
    get nextRun()         { return this.jobStatus?.nextRun  ? new Date(this.jobStatus.nextRun).toLocaleString()  : 'N/A'; }
    get frequency()       { return 'Every 15 minutes'; }

    get statusBadgeClass() {
        if (this.isCalculating)  return 'slds-badge slds-badge_lightest status-badge-running';
        if (this.isJobScheduled) return 'slds-badge slds-badge_lightest status-badge-active';
        return 'slds-badge slds-badge_lightest status-badge-paused';
    }

    get statusBadgeLabel() {
        if (this.isCalculating)  return 'Calculating…';
        if (this.isJobScheduled) return 'Active';
        return 'Paused';
    }

    // ── Handlers ─────────────────────────────────────────────────
    // async handleRefreshStatus() {
    //     await Promise.all([
    //         refreshApex(this._dashboardWireResult),
    //         refreshApex(this._jobStatusWireResult)
    //     ]);
    //     this.checkIfJobRunning();
    //     this.dispatchEvent(new ShowToastEvent({
    //         title: 'Refreshed', message: 'Dashboard data refreshed.', variant: 'success'
    //     }));
    // }

    async handleRefreshStatus() {
    await Promise.all([
        this.loadDashboardData(),
        refreshApex(this._jobStatusWireResult)
    ]);
    this.checkIfJobRunning();
    this.dispatchEvent(new ShowToastEvent({
        title: 'Refreshed', message: 'Dashboard data refreshed.', variant: 'success'
    }));
}

    async handleRunNow() {
        try {
            this.isCalculating = true;
            await runNow();
            this.dispatchEvent(new ShowToastEvent({
                title: 'Calculation Started', message: 'Metrics are being recalculated.', variant: 'info'
            }));
            // Refresh data after 10 seconds
            setTimeout(async () => {
    await this.loadDashboardData();
    this.isCalculating = false;
}, 10000);
        } catch (error) {
            this.isCalculating = false;
            this.dispatchEvent(new ShowToastEvent({
                title: 'Error', message: error?.body?.message || 'Failed to run.', variant: 'error'
            }));
        }
    }

    async handleScheduleJob() {
        try {
            await scheduleJob();
            await refreshApex(this._jobStatusWireResult);
            this.dispatchEvent(new ShowToastEvent({
                title: 'Job Activated', message: 'Recurring job scheduled successfully.', variant: 'success'
            }));
        } catch (error) {
            this.dispatchEvent(new ShowToastEvent({
                title: 'Error', message: error?.body?.message || 'Failed to schedule.', variant: 'error'
            }));
        }
    }

    async handlePauseJob() {
        try {
            await abortJob();
            await refreshApex(this._jobStatusWireResult);
            this.dispatchEvent(new ShowToastEvent({
                title: 'Job Paused', message: 'Recurring job has been stopped.', variant: 'success'
            }));
        } catch (error) {
            this.dispatchEvent(new ShowToastEvent({
                title: 'Error', message: error?.body?.message || 'Failed to pause.', variant: 'error'
            }));
        }
    }
}