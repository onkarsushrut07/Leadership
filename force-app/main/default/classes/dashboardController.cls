public with sharing class dashboardController {


    @AuraEnabled(cacheable=true)
    public static Boolean checkExistingSetup() {
        return [SELECT COUNT() FROM Dashboard_Metric__c LIMIT 1] > 0;
    }

    
    @AuraEnabled(cacheable=true)
    public static List<String> getIndustries() {
        List<String> result = new List<String>();
        try {
            Schema.DescribeFieldResult fieldDesc =
                Dashboard_Metric__c.Industry__c.getDescribe();
    
            for (Schema.PicklistEntry entry : fieldDesc.getPicklistValues()) {
                if (entry.isActive()) {
                    result.add(entry.getLabel());
                }
            }
        } catch (Exception ex) {
            throw new AuraHandledException('Could not load industries: ' + ex.getMessage());
        }
        return result;
    }


    @AuraEnabled(cacheable=true)
    public static List<MetricWrapper> getMetricsLibrary() {
        List<MetricWrapper> result = new List<MetricWrapper>();

        for (Dashboard_Metric__c m : [
            SELECT
                Id,
                Name,
                Category__c,
                Category__r.Name,
                Category__r.Sort_Order__c,
                Source_Object__c,
                Source_Field__c,
                Aggregation__c,
                Filter_Criteria__c,
                Target_Value__c,
                Warning_Threshold__c,
                Danger_Threshold__c,
                Is_Default__c,
                Is_Active__c,
                Sort_Order__c,
                Metric_type__c,
                User__c,
                Industry__c
            FROM Dashboard_Metric__c
            WHERE Is_Active__c = true
            ORDER BY
                Category__r.Sort_Order__c ASC NULLS LAST,
                Sort_Order__c ASC NULLS LAST
        ]) {
            result.add(new MetricWrapper(m));
        }

        return result;
    }

    @AuraEnabled(cacheable=true)
    public static List<FieldOption> getObjectFields(String objectName) {
        List<FieldOption> result = new List<FieldOption>();
        try {
            Schema.SObjectType objType = Schema.getGlobalDescribe().get(objectName);
            if (objType == null) return result;

            for (String fieldName : objType.getDescribe().fields.getMap().keySet()) {
                Schema.DescribeFieldResult f = objType.getDescribe().fields.getMap()
                    .get(fieldName).getDescribe();
                if (!f.isFilterable()) continue;
                result.add(new FieldOption(f.getLabel(), f.getName()));
            }
            result.sort();
        } catch (Exception ex) {
            throw new AuraHandledException('Could not load fields: ' + ex.getMessage());
        }
        return result;
    }

    @AuraEnabled
    public static void saveDataSource(String metricsJson) {
        List<DataSourcePayload> payloads = (List<DataSourcePayload>)
            JSON.deserialize(metricsJson, List<DataSourcePayload>.class);

        List<Dashboard_Metric__c> toUpdate = new List<Dashboard_Metric__c>();

        for (DataSourcePayload p : payloads) {
            toUpdate.add(new Dashboard_Metric__c(
                Id                 = p.metricId,
                Source_Object__c   = p.sourceObject,
                Source_Field__c    = p.sourceField,
                Aggregation__c     = p.aggregation,
                Filter_Criteria__c = p.filterJson,
                Industry__c        = p.industry        // ← persist the selected industry
            ));
        }

        update toUpdate;
    }

    public class MetricWrapper {
        @AuraEnabled public String  metricId         { get; set; }  // Salesforce record Id
        @AuraEnabled public String  name             { get; set; }
        @AuraEnabled public String  category         { get; set; }  // Category__r.Name
        @AuraEnabled public String  categoryId       { get; set; }  // Category__c
        @AuraEnabled public String  sourceObject     { get; set; }
        @AuraEnabled public String  sourceField      { get; set; }
        @AuraEnabled public String  aggregation      { get; set; }
        @AuraEnabled public String  filterCriteria   { get; set; }
        @AuraEnabled public String  metricType       { get; set; }
        @AuraEnabled public Decimal targetValue      { get; set; }
        @AuraEnabled public Decimal warningThreshold { get; set; }
        @AuraEnabled public Decimal dangerThreshold  { get; set; }
        @AuraEnabled public Boolean isDefault        { get; set; }
        @AuraEnabled public Integer sortOrder        { get; set; }
        @AuraEnabled public String  userId           { get; set; }
        @AuraEnabled public String  industryDefaults { get; set; }  // from Industry__c — semi-colon separated

        public MetricWrapper(Dashboard_Metric__c m) {
            this.metricId         = m.Id;
            this.name             = m.Name;
            this.category         = m.Category__r?.Name;
            this.categoryId       = m.Category__c;
            this.sourceObject     = m.Source_Object__c;
            this.sourceField      = m.Source_Field__c;
            this.aggregation      = m.Aggregation__c;
            this.filterCriteria   = m.Filter_Criteria__c;
            this.metricType       = m.Metric_type__c;
            this.targetValue      = m.Target_Value__c;
            this.warningThreshold = m.Warning_Threshold__c;
            this.dangerThreshold  = m.Danger_Threshold__c;
            this.isDefault        = m.Is_Default__c;
            this.sortOrder        = (Integer) m.Sort_Order__c;
            this.userId           = m.User__c;
            this.industryDefaults = m.Industry__c;   // ← now mapped from Industry__c field
        }
    }

    public class FieldOption implements Comparable {
        @AuraEnabled public String label { get; set; }
        @AuraEnabled public String value { get; set; }

        public FieldOption(String label, String value) {
            this.label = label;
            this.value = value;
        }

        public Integer compareTo(Object other) {
            return this.label.compareTo(((FieldOption) other).label);
        }
    }

    public class DataSourcePayload {
        public String metricId;
        public String sourceObject;
        public String sourceField;
        public String aggregation;
        public String filterJson;
        public String industry;    // ← new field — maps to Industry__c on save
    }

// ─────────────────────────────────────────────────────────────────
//  ADD these two methods to dashboardController.cls
// ─────────────────────────────────────────────────────────────────

/**
 * Returns all active Dashboard_Category__c records.
 * Used by the modal to populate the Category dropdown.
 */
@AuraEnabled(cacheable=true)
public static List<CategoryOption> getCategories() {
    List<CategoryOption> result = new List<CategoryOption>();
    for (Dashboard_Category__c c : [
        SELECT Id, Name
        FROM   Dashboard_Category__c
        WHERE  Is_Active__c = true
        ORDER BY Sort_Order__c ASC NULLS LAST
    ]) {
        result.add(new CategoryOption(c.Id, c.Name));
    }
    return result;
}

/**
 * Creates a new Dashboard_Metric__c record from the modal payload.
 * Returns the new record Id so the wizard can refresh.
 */
@AuraEnabled
public static String createMetric(String metricJson) {
    Map<String, Object> payload = (Map<String, Object>)
        JSON.deserializeUntyped(metricJson);

    Dashboard_Metric__c m = new Dashboard_Metric__c(
        Name              = (String)  payload.get('name'),
        Category__c       = (String)  payload.get('categoryId'),
        Source_Object__c  = (String)  payload.get('sourceObject'),
        Source_Field__c   = (String)  payload.get('sourceField'),
        Aggregation__c    = (String)  payload.get('aggregation'),
        Metric_type__c    = (String)  payload.get('metricType'),
        Target_Value__c   = payload.get('targetValue') != null
                            ? Decimal.valueOf(String.valueOf(payload.get('targetValue'))) : null,
        Sort_Order__c     = payload.get('sortOrder') != null
                            ? Decimal.valueOf(String.valueOf(payload.get('sortOrder'))) : null,
        Industry__c       = (String)  payload.get('industry'),
        Is_Default__c     = payload.get('isDefault') == true,
        Is_Active__c      = true
    );

    insert m;
    return m.Id;
}

// ── Add this inner class alongside the others ──────────────────

public class CategoryOption {
    @AuraEnabled public String id   { get; set; }
    @AuraEnabled public String name { get; set; }

    public CategoryOption(String id, String name) {
        this.id   = id;
        this.name = name;
    }
}

/**
 * Returns active Salesforce users for the Owner picklist.
 * Lightweight — only Id and Name.
 */
@AuraEnabled(cacheable=true)
public static List<UserOption> getActiveUsers() {
    List<UserOption> result = new List<UserOption>();
    for (User u : [
        SELECT Id, Name
        FROM   User
        WHERE  IsActive = true
          AND  UserType = 'Standard'
        ORDER BY Name ASC
        LIMIT  200
    ]) {
        result.add(new UserOption(u.Id, u.Name));
    }
    return result;
}

/**
 * Persists target / threshold / owner values for each selected metric.
 * Called at the end of Step 4 before moving to Step 5.
 */
@AuraEnabled
public static void saveTargets(String targetsJson) {
    try {
        List<TargetPayload> payloads = (List<TargetPayload>)
            JSON.deserialize(targetsJson, List<TargetPayload>.class);

        // Extract metric IDs
        Set<String> metricIds = new Set<String>();
        for (TargetPayload p : payloads) {
            metricIds.add(p.metricId);
        }

        // Query existing records to preserve required fields
        Map<Id, Dashboard_Metric__c> existingMetrics = new Map<Id, Dashboard_Metric__c>([
            SELECT Id, Source_Field__c, Source_Object__c, Category__c
            FROM Dashboard_Metric__c
            WHERE Id IN :metricIds
        ]);

        List<Dashboard_Metric__c> toUpdate = new List<Dashboard_Metric__c>();

        for (TargetPayload p : payloads) {
            Dashboard_Metric__c metric = existingMetrics.get(p.metricId);
            if (metric != null) {
                // Update target-related fields
                metric.Target_Value__c = p.targetValue;
                metric.Warning_Threshold__c = p.warningThreshold;
                metric.Danger_Threshold__c = p.dangerThreshold;
                metric.User__c = String.isBlank(p.ownerId) ? null : p.ownerId;
                
                toUpdate.add(metric);
            }
        }

        if (!toUpdate.isEmpty()) {
            update toUpdate;
        }
    } catch (Exception ex) {
        throw new AuraHandledException('Failed to save targets: ' + ex.getMessage() + ' | Line: ' + ex.getLineNumber());
    }
}

// ── Inner classes ─────────────────────────────────────────────────

public class UserOption {
    @AuraEnabled public String id   { get; set; }
    @AuraEnabled public String name { get; set; }

    public UserOption(String id, String name) {
        this.id   = id;
        this.name = name;
    }
}

public class TargetPayload {
    public String  metricId;
    public Decimal targetValue;
    public Decimal warningThreshold;
    public Decimal dangerThreshold;
    public String  ownerId;
}


/**
 * Step 5 — triggers an immediate metric calculation for the current week.
 * Queues a future/queueable job so the UI doesn't time out.
 * Returns a simple status string so the LWC can poll or just show a toast.
 */
@AuraEnabled
public static String generateDashboard() {
    try {
        System.enqueueJob(new MetricCalculatorQueueable());
    } catch (Exception ex) {
        throw new AuraHandledException('Failed to start calculation: ' + ex.getMessage());
    }
    try {
        JobManagementService.scheduleJob();
    } catch (Exception ex) {
        // Job already scheduled or CRON conflict — not fatal, log and continue
        System.debug('generateDashboard: scheduleJob skipped — ' + ex.getMessage());
    }
    return 'QUEUED';
}

/**
 * Loads sample data — delegates to ceo_SampleDataGenerator.
 */
@AuraEnabled
public static void loadSampleData() {
    try {
        SampleDataGenerator.generate();
    } catch (Exception ex) {
        throw new AuraHandledException('Failed to load sample data: ' + ex.getMessage());
    }
}

/**
 * Clears all records flagged Is_Sample__c = true.
 * Delegates to ceo_SampleDataCleaner.
 */
@AuraEnabled
public static void clearSampleData() {
    try {
        sampleDataGenerator.clear();
    } catch (Exception ex) {
        throw new AuraHandledException('Failed to clear sample data: ' + ex.getMessage());
    }
}

/**
 * Returns true if any Weekly_Entry__c records exist for the current week —
 * used by the LWC to decide whether to show "Calculating…" or "Ready".
 */
@AuraEnabled(cacheable=false)
public static Boolean hasCurrentWeekData() {
    Date weekStart = getWeekStart(Date.today());
    return [
        SELECT COUNT()
        FROM   Weekly_Entry__c
        WHERE  Week_Start__c = :weekStart
        LIMIT  1
    ] > 0;
}

/**
 * Helper method to calculate the start of the week (Monday) for a given date.
 */
private static Date getWeekStart(Date inputDate) {
    // Convert Date to Datetime to use format() method
    Datetime dt = Datetime.newInstance(inputDate.year(), inputDate.month(), inputDate.day());
    
    // Get the day of week (1=Monday, 2=Tuesday, ..., 7=Sunday)
    String dayOfWeek = dt.format('u');
    Integer dayNum = Integer.valueOf(dayOfWeek);
    
    // Calculate days to subtract to get to Monday (day 1)
    // If Monday (1), stay; if Tuesday (2), go back 1; if Sunday (7), go back 6, etc.
    Integer daysToSubtract = dayNum == 7 ? 6 : dayNum - 1;
    
    return inputDate.addDays(-daysToSubtract);
}

@AuraEnabled(cacheable=false)
public static List<WeeklyEntryWrapper> getDashboardData() {
    Date weekStart = getWeekStart(Date.today());
    List<WeeklyEntryWrapper> result = new List<WeeklyEntryWrapper>();

    for (Weekly_Entry__c e : [
        SELECT
            Id,
            Metric__c,
            Metric__r.Name,
            Metric__r.Category__r.Name,
            Metric__r.Category__r.Sort_Order__c,
            Metric__r.Sort_Order__c,
            Metric__r.Target_Value__c,
            Metric__r.Warning_Threshold__c,
            Metric__r.Danger_Threshold__c,
            Metric__r.Metric_type__c,
            Value__c,
            Previous_Value__c,
            Status__c,
            Week_Start__c
        FROM Weekly_Entry__c
        WHERE Week_Start__c = :weekStart
          AND Metric__r.Is_Active__c = true
        ORDER BY
            Metric__r.Category__r.Sort_Order__c ASC NULLS LAST,
            Metric__r.Sort_Order__c ASC NULLS LAST
    ]) {
        result.add(new WeeklyEntryWrapper(e));
    }
    return result;
}

public class WeeklyEntryWrapper {
    @AuraEnabled public String  metricId         { get; set; }
    @AuraEnabled public String  metricName       { get; set; }
    @AuraEnabled public String  category         { get; set; }
    @AuraEnabled public Decimal currentValue     { get; set; }
    @AuraEnabled public Decimal previousValue    { get; set; }
    @AuraEnabled public Decimal targetValue      { get; set; }
    @AuraEnabled public Decimal warningThreshold { get; set; }
    @AuraEnabled public Decimal dangerThreshold  { get; set; }
    @AuraEnabled public String  ragStatus        { get; set; }
    @AuraEnabled public String  trend            { get; set; }
    @AuraEnabled public String  metricType       { get; set; }

    public WeeklyEntryWrapper(Weekly_Entry__c e) {
        this.metricId         = e.Metric__c;
        this.metricName       = e.Metric__r.Name;
        this.category         = e.Metric__r.Category__r?.Name;
        this.currentValue     = e.Value__c;
        this.previousValue    = e.Previous_Value__c;
        this.targetValue      = e.Metric__r.Target_Value__c;
        this.warningThreshold = e.Metric__r.Warning_Threshold__c;
        this.dangerThreshold  = e.Metric__r.Danger_Threshold__c;
        this.ragStatus        = e.Status__c;
        this.metricType       = e.Metric__r.Metric_type__c;

        if (e.Value__c != null && e.Previous_Value__c != null && e.Previous_Value__c != 0) {
            this.trend = e.Value__c > e.Previous_Value__c ? 'up'
                       : e.Value__c < e.Previous_Value__c ? 'down' : 'flat';
        } else {
            this.trend = 'flat';
        }
    }
}
}