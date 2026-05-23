/**
 * Service class for managing scheduled jobs in the CEO Dashboard.
 * Provides methods to schedule, abort, run, and monitor metric calculation jobs.
 */
public with sharing class JobManagementService {
    
    private static final String JOB_NAME = 'CEO Dashboard - Weekly Metric Refresh';
// private static final String CRON_EXPRESSION = '0 0,15,30,45 * * * ? *';   
private static final String CRON_EXPRESSION = '0 0 6 * * ? *';

    /**
     * Schedules the WeeklyMetricScheduler job if not already scheduled.
     * @return The scheduled job ID
     */
    @AuraEnabled
    public static String scheduleJob() {
        try {
            // Check if job is already scheduled
            List<CronTrigger> existingJobs = [
                SELECT Id, CronJobDetail.Name, State, NextFireTime
                FROM CronTrigger
                WHERE CronJobDetail.Name = :JOB_NAME
                AND State IN ('WAITING', 'ACQUIRED')
                LIMIT 1
            ];
            
            if (!existingJobs.isEmpty()) {
    return existingJobs[0].Id; // already running — return existing job Id
}
            
            // Schedule the job
            String jobId = System.schedule(JOB_NAME, CRON_EXPRESSION, new WeeklyMetricScheduler());
            
            return jobId;
            
        } catch (Exception ex) {
            throw new AuraHandledException('Failed to schedule job: ' + ex.getMessage());
        }
    }
    
    /**
     * Aborts/unschedules the metric refresh job.
     * @return Success message
     */
    @AuraEnabled
    public static String abortJob() {
        try {
            List<CronTrigger> jobs = [
                SELECT Id
                FROM CronTrigger
                WHERE CronJobDetail.Name = :JOB_NAME
                AND State != 'DELETED'
            ];
            
            if (jobs.isEmpty()) {
                throw new AuraHandledException('No active job found to abort.');
            }
            
            for (CronTrigger job : jobs) {
                System.abortJob(job.Id);
            }
            
            return 'Job successfully paused.';
            
        } catch (Exception ex) {
            throw new AuraHandledException('Failed to abort job: ' + ex.getMessage());
        }
    }
    
    /**
     * Immediately executes metric calculation without waiting for scheduled time.
     * @return Success message
     */
    @AuraEnabled
    public static String runNow() {
        try {
            // Enqueue the metric calculation job immediately
            System.enqueueJob(new MetricCalculatorQueueable());
            
            return 'Metric calculation started. Results will be available shortly.';
            
        } catch (Exception ex) {
            throw new AuraHandledException('Failed to run job: ' + ex.getMessage());
        }
    }
    
    /**
     * Gets the current status of the scheduled job.
     * @return JobStatus wrapper with job details
     */
    @AuraEnabled(cacheable=true)
    public static JobStatus getJobStatus() {
        try {
            List<CronTrigger> jobs = [
                SELECT Id, CronJobDetail.Name, State, PreviousFireTime, NextFireTime,
                       CronExpression, TimesTriggered, CreatedDate
                FROM CronTrigger
                WHERE CronJobDetail.Name = :JOB_NAME
                AND State != 'DELETED'
                LIMIT 1
            ];
            
            if (jobs.isEmpty()) {
                return new JobStatus(false, null, null, null, null, 0);
            }
            
            CronTrigger job = jobs[0];
            
            return new JobStatus(
                true,
                job.State,
                job.PreviousFireTime,
                job.NextFireTime,
                CRON_EXPRESSION,
                job.TimesTriggered
            );
            
        } catch (Exception ex) {
            throw new AuraHandledException('Failed to get job status: ' + ex.getMessage());
        }
    }
    
    /**
     * Checks if any async jobs (Queueable/Batch) are currently running.
     * @return True if jobs are running
     */
    @AuraEnabled(cacheable=false)
    public static Boolean isJobRunning() {
        try {
            List<AsyncApexJob> runningJobs = [
                SELECT Id, Status, JobType
                FROM AsyncApexJob
                WHERE JobType IN ('Queueable', 'BatchApex')
                AND ApexClass.Name IN ('metricCalculatorQueueable', 'WeeklyMetricScheduler')
                AND Status IN ('Queued', 'Processing', 'Preparing')
                LIMIT 1
            ];
            
            return !runningJobs.isEmpty();
            
        } catch (Exception ex) {
            return false;
        }
    }
    
    /**
     * Wrapper class for job status information.
     */
    public class JobStatus {
        @AuraEnabled public Boolean isScheduled { get; set; }
        @AuraEnabled public String state { get; set; }
        @AuraEnabled public DateTime lastRun { get; set; }
        @AuraEnabled public DateTime nextRun { get; set; }
        @AuraEnabled public String frequency { get; set; }
        @AuraEnabled public Integer timesTriggered { get; set; }
        
        public JobStatus(Boolean isScheduled, String state, DateTime lastRun, 
                        DateTime nextRun, String frequency, Integer timesTriggered) {
            this.isScheduled = isScheduled;
            this.state = state;
            this.lastRun = lastRun;
            this.nextRun = nextRun;
            this.frequency = frequency;
            this.timesTriggered = timesTriggered;
        }
    }
}