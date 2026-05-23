public with sharing class metricCalculatorQueueable implements Queueable {
    public void execute(QueueableContext ctx) {
        try {
            WeeklyMetricCalculator calc = new WeeklyMetricCalculator();
            calc.calculateAndUpsert();
        } catch (Exception e) {
            // Log full stack trace so failures are visible in debug logs / Apex Jobs
            System.debug('Metric calculation failed: ' + e.getMessage());
            System.debug(e.getStackTraceString());
            // Rethrow so the AsyncApexJob records the error and you can inspect the stack trace in Setup
            throw e;
        }
    }
}
