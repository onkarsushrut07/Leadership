# CEO Dashboard - Generate Flow & Job Management Documentation

## Overview

This document describes the complete Generate Dashboard flow and Job Management system for the Salesforce CEO Dashboard package.

---

## Architecture

### Components

1. **Apex Classes**
   - `WeeklyMetricScheduler` - Scheduled Apex for automatic metric refresh
   - `JobManagementService` - Helper service for job control operations
   - `MetricCalculatorQueueable` - Queueable Apex for async metric calculation
   - `DashboardController` - Main controller with generate and data methods

2. **Lightning Web Components**
   - `setupWizard` - 5-step configuration wizard
   - `dashboardHome` - Main dashboard with metrics and job controls

3. **Lightning App Page**
   - `CEO_Dashboard_Home` - App page hosting dashboardHome component

---

## Generate Dashboard Flow

### Step-by-Step Process

#### Step 1: User Initiates Generation
When user reaches Step 5 in Setup Wizard:

1. **Auto-trigger** - `renderedCallback()` automatically calls `handleGenerateDashboard()`
2. **Status Update** - UI shows "Calculating metrics..." spinner
3. **No manual click needed** - Generation starts immediately on step entry

#### Step 2: Immediate Metric Calculation
```javascript
async handleGenerateDashboard() {
    this._generateStatus = 'generating';
    
    // Trigger immediate calculation
    await generateDashboard();  // Enqueues MetricCalculatorQueueable
    
    // Poll for completion
    await this._pollForData(15, 2000);  // Max 30 seconds
    
    // Schedule recurring job
    await scheduleJob();  // JobManagementService.scheduleJob()
    
    this._generateStatus = 'done';
}
```

#### Step 3: Queueable Execution
**MetricCalculatorQueueable.cls:**
```apex
public void execute(QueueableContext ctx) {
    WeeklyMetricCalculator calc = new WeeklyMetricCalculator();
    calc.calculateAndUpsert();  // Creates Weekly_Entry__c records
}
```

#### Step 4: Polling for Completion
**Polling Logic:**
- Polls every 2 seconds
- Maximum 15 attempts (30 seconds total)
- Checks `hasCurrentWeekData()` method
- Returns when Weekly_Entry__c records exist for current week

#### Step 5: Schedule Recurring Job
**Automatic Scheduling:**
- Calls `JobManagementService.scheduleJob()`
- Schedules `WeeklyMetricScheduler` with CRON expression: `0 0,15,30,45 * * * ?`
- Runs every 15 minutes automatically
- Silently continues if job already scheduled

#### Step 6: Success & Navigation
- Shows success message with metric count
- Displays summary cards
- Provides "Go to Dashboard" button
- Optional: Load sample data (8 weeks)

---

## Job Management System

### Scheduled Job Configuration

**WeeklyMetricScheduler.cls:**
```apex
public class WeeklyMetricScheduler implements Schedulable {
    public void execute(SchedulableContext ctx) {
        System.enqueueJob(new MetricCalculatorQueueable());
    }
}
```

**Schedule:** Every 15 minutes (0, 15, 30, 45 minutes past each hour)

### Job Management Service

**JobManagementService.cls** provides these operations:

#### 1. Schedule Job
```apex
@AuraEnabled
public static String scheduleJob()
```
- Checks if job already scheduled
- Creates new scheduled job
- Returns job ID
- Throws error if already exists

#### 2. Abort/Pause Job
```apex
@AuraEnabled
public static String abortJob()
```
- Finds active job
- Calls `System.abortJob()`
- Returns success message

#### 3. Run Now
```apex
@AuraEnabled
public static String runNow()
```
- Enqueues MetricCalculatorQueueable immediately
- Bypasses schedule
- Returns confirmation message

#### 4. Get Job Status
```apex
@AuraEnabled(cacheable=false)
public static JobStatus getJobStatus()
```
Returns:
- `isScheduled` - Boolean
- `state` - Job state (WAITING, PAUSED, etc.)
- `lastRun` - DateTime of previous execution
- `nextRun` - DateTime of next scheduled execution
- `frequency` - CRON expression
- `timesTriggered` - Execution count

#### 5. Is Job Running
```apex
@AuraEnabled(cacheable=false)
public static Boolean isJobRunning()
```
- Queries AsyncApexJob for active queueable jobs
- Returns true if calculation in progress

---

## Dashboard Home Page

### UI Sections

#### Section 1: Weekly Metrics Dashboard
- **Metric Cards** - Grouped by category (Revenue, Pipeline, Conversion, Activity)
- **RAG Status** - Color-coded borders (Green/Yellow/Red)
- **Trend Arrows** - Up/Down indicators vs previous week
- **Week Selector** - Navigate historical data

#### Section 2: Scheduled Job Status
Displays:
- Job Name: "CEO Dashboard - Weekly Metric Refresh"
- Status Badge: Active/Paused/Calculating
- Last Run: Timestamp of previous execution
- Next Run: Timestamp of next scheduled execution
- Frequency: "Every 15 minutes"
- Times Triggered: Total execution count

#### Section 3: Job Controls
**Buttons:**
- **Run Now** - Immediate calculation (disabled while running)
- **Activate Job** - Schedule job (shown when paused)
- **Pause Job** - Stop automatic refresh (shown when active)
- **Refresh Status** - Update all display data

#### Section 4: Info Box
Explains:
- Automatic refresh schedule
- Manual trigger option
- Data synchronization

---

## Auto-Refresh Mechanism

### Dashboard Component
**dashboardHome.js:**
```javascript
connectedCallback() {
    // Auto-refresh every 30 seconds
    this._refreshInterval = setInterval(() => {
        this.refreshJobStatus();
        this.checkIfJobRunning();
    }, 30000);
}
```

### Benefits
- Real-time status updates
- Automatic calculation detection
- No manual refresh needed
- Background polling

---

## Error Handling

### Generate Flow Errors
**Handled scenarios:**
1. Queueable enqueue failure
2. Polling timeout (30s max)
3. Schedule conflict (job exists)
4. Apex governor limits

**User Experience:**
- Error message displayed
- "Retry Calculation" button
- Back button enabled
- No data corruption

### Job Management Errors
**Handled scenarios:**
1. Job already scheduled
2. No job to abort
3. Enqueue limit reached
4. Permission issues

**Error Display:**
- Toast notifications
- Inline error messages
- State preservation
- Graceful degradation

---

## Governor Limits & Best Practices

### Queueable Considerations
- **1 enqueue per transaction** - Single job per calculation
- **Bulk processing** - All metrics calculated together
- **Async execution** - No UI timeout
- **Error isolation** - Individual metric failures logged

### Scheduled Job Considerations
- **100 max scheduled jobs** - One job for entire org
- **15-minute intervals** - Balance freshness vs limits
- **Query optimization** - Selective SOQL in calculator
- **Future-proof** - Can adjust frequency via CRON

### LWC Performance
- **Wire caching** - Metrics library cached
- **Refresh on demand** - Manual refresh available
- **Optimistic UI** - Immediate feedback
- **Polling timeout** - 30s max prevents indefinite wait

---

## Setup Wizard Optimizations

### UI Improvements
1. **Reduced White Space**
   - Compact padding in wizard-content
   - Tighter accordion sections
   - Smaller metric boxes in Step 3/4

2. **Progress Bar Simplification**
   - 5 clear steps with sub-labels
   - Visual completion indicators
   - Active step highlighting

3. **Button Validation**
   - Next button disabled until requirements met
   - Clear error messages
   - Smart defaults provided

4. **Threshold Legend**
   - Prominent placement in Step 4
   - Visual RAG preview
   - Clear percentage ranges

### Step Flow
```
Step 1: Welcome
  └─> Industry selection (optional, pre-filters Step 2)

Step 2: Select Metrics
  └─> Choose from 18 pre-built metrics
  └─> Table view with source/aggregation visible
  └─> Validation: At least 1 metric required

Step 3: Data Source
  └─> Auto-saves on Next click
  └─> Dynamic field loading per object
  └─> Multi-filter support with AND/OR logic

Step 4: Set Targets
  └─> Pre-filled defaults from TARGET_DEFAULTS_BY_NAME
  └─> RAG thresholds (Warning: 80%, Danger: 60%)
  └─> Owner assignment
  └─> Saves on Next → advances to Step 5

Step 5: Generate
  └─> Auto-triggers calculation on entry
  └─> Polls for completion
  └─> Schedules recurring job
  └─> Success → Go to Dashboard
```

---

## Testing Checklist

### Generate Flow
- [ ] Fresh org - First time generation
- [ ] Re-generation - Clicking "Recalculate"
- [ ] Polling timeout - Verify graceful handling
- [ ] Schedule conflict - Job already exists

### Job Management
- [ ] Schedule from wizard - Auto-schedule on generation
- [ ] Manual schedule - Activate button in dashboard
- [ ] Pause job - Verify state changes
- [ ] Run now - Immediate execution
- [ ] Refresh status - Live updates

### Dashboard Display
- [ ] Metric cards - Correct values and colors
- [ ] RAG status - Threshold calculation accurate
- [ ] Trend arrows - Previous week comparison
- [ ] Job status - Real-time updates
- [ ] Auto-refresh - 30-second polling works

### Error Scenarios
- [ ] Governor limits - 100 scheduled jobs
- [ ] No metrics selected - Validation prevents advance
- [ ] Invalid thresholds - Warning < Danger handled
- [ ] Permission errors - Clear messaging

---

## Deployment Notes

### Required Metadata
1. Apex Classes:
   - WeeklyMetricScheduler.cls
   - JobManagementService.cls
   - MetricCalculatorQueueable.cls
   - DashboardController.cls

2. LWC Components:
   - setupWizard (HTML, JS, CSS, meta.xml)
   - dashboardHome (HTML, JS, CSS, meta.xml)

3. FlexiPages:
   - CEO_Dashboard_Home.flexipage-meta.xml

### Post-Deployment Steps
1. Assign permission sets to users
2. Add dashboardHome to Lightning App navigation
3. Configure tab for CEO_Dashboard_Home page
4. Test schedule creation with admin user
5. Verify automatic refresh after 15 minutes

---

## Maintenance & Monitoring

### Job Monitoring
**SOQL to check scheduled job:**
```sql
SELECT Id, CronJobDetail.Name, State, PreviousFireTime, NextFireTime
FROM CronTrigger
WHERE CronJobDetail.Name = 'CEO Dashboard - Weekly Metric Refresh'
```

**SOQL to check async execution:**
```sql
SELECT Id, Status, JobType, ApexClass.Name, CreatedDate, CompletedDate
FROM AsyncApexJob
WHERE ApexClass.Name = 'MetricCalculatorQueueable'
ORDER BY CreatedDate DESC
LIMIT 10
```

### Troubleshooting

**Issue:** Metrics not updating
- Check scheduled job state
- Verify job hasn't been aborted
- Check AsyncApexJob for errors
- Review debug logs

**Issue:** Slow calculation
- Check number of active metrics
- Review filter complexity
- Verify data volume
- Consider batch processing for large orgs

**Issue:** Schedule limit reached
- Audit existing scheduled jobs
- Remove unused jobs
- Consolidate schedules if possible

---

## Future Enhancements

### Potential Improvements
1. **Custom Schedule Frequency** - Let admins choose interval
2. **Email Notifications** - Alert on calculation failures
3. **Batch Processing** - For orgs with 500+ metrics
4. **Calculation History** - Track execution times and errors
5. **Smart Scheduling** - Skip calculation if no data changes
6. **Mobile Optimization** - Responsive dashboard improvements
7. **Export Functionality** - CSV/Excel download of metrics
8. **Dashboard Variants** - Multiple dashboard configurations

---

## Support & Resources

### Documentation Links
- Salesforce Scheduled Apex: https://developer.salesforce.com/docs/atlas.en-us.apexcode.meta/apexcode/apex_scheduler.htm
- Queueable Apex: https://developer.salesforce.com/docs/atlas.en-us.apexcode.meta/apexcode/apex_queueing_jobs.htm
- LWC Best Practices: https://developer.salesforce.com/docs/component-library/documentation/en/lwc

### Key Contacts
- Development Team: [Your Team Email]
- Support: [Support Email]
- Documentation: [Wiki/Confluence Link]

---

**Last Updated:** May 14, 2026
**Version:** 1.0.0
**Author:** Agentforce Development Team