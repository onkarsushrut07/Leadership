/**
 * Scheduled Apex class that runs every 15 minutes to refresh dashboard metrics.
 * Executes the WeeklyMetricQueueable to calculate and update Weekly_Entry__c records.
 * 
 * Schedule expression: 0 0,15,30,45 * * * ?
 * This runs at 0, 15, 30, 45 minutes past every hour.
 */
public with sharing class WeeklyMetricScheduler implements Schedulable {
    
    /**
     * Execute method called by Salesforce scheduler.
     * Enqueues the metric calculation job.
     */
    public void execute(SchedulableContext ctx) {
        try {
            // Execute the queueable job to calculate metrics
            System.enqueueJob(new MetricCalculatorQueueable());
            
            // Log success
            System.debug('WeeklyMetricScheduler: Successfully enqueued MetricCalculatorQueueable');
            
        } catch (Exception ex) {
            // Log the error
            System.debug(LoggingLevel.ERROR, 
                'WeeklyMetricScheduler: Failed to enqueue job - ' + ex.getMessage());
            
            // In a production environment, you might want to:
            // - Send email notification
            // - Create a log record
            // - Trigger an alert
        }
    }
}