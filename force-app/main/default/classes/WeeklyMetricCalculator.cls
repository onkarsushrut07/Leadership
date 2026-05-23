public with sharing class weeklyMetricCalculator {
    
    public void calculateAndUpsert() {
        Date weekStart = getWeekStart(Date.today());
        
        List<Dashboard_Metric__c> metrics = [
            SELECT Id, Name, Source_Object__c, Source_Field__c, 
                   Aggregation__c, Filter_Criteria__c,
                   Target_Value__c, Warning_Threshold__c, Danger_Threshold__c
            FROM Dashboard_Metric__c
            WHERE Is_Active__c = true
              AND Source_Object__c != null
              AND Source_Field__c != null
              AND Aggregation__c != null
        ];
        
        if (metrics.isEmpty()) return;
        
        Map<Id, Weekly_Entry__c> existingEntries = new Map<Id, Weekly_Entry__c>();
        for (Weekly_Entry__c entry : [
            SELECT Id, Metric__c, Value__c, Previous_Value__c
            FROM Weekly_Entry__c
            WHERE Week_Start__c = :weekStart
        ]) {
            existingEntries.put(entry.Metric__c, entry);
        }
        
        List<Weekly_Entry__c> toUpsert = new List<Weekly_Entry__c>();
        
        for (Dashboard_Metric__c metric : metrics) {
            try {
                Decimal calculatedValue = calculateMetricValue(metric);
                
                List<Weekly_Entry__c> prevEntries = [
                    SELECT Value__c
                    FROM Weekly_Entry__c
                    WHERE Metric__c = :metric.Id
                      AND Week_Start__c < :weekStart
                    ORDER BY Week_Start__c DESC
                    LIMIT 1
                ];
                Decimal previousValue = prevEntries.isEmpty() ? null : prevEntries[0].Value__c;
                
                String status = calculateStatus(
                    calculatedValue,
                    metric.Target_Value__c,
                    metric.Warning_Threshold__c,
                    metric.Danger_Threshold__c
                );
                
                Weekly_Entry__c entry;
                if (existingEntries.containsKey(metric.Id)) {
                    entry = existingEntries.get(metric.Id);
                    entry.Value__c          = calculatedValue;
                    entry.Previous_Value__c = previousValue;
                    entry.Status__c         = status;
                } else {
                    entry = new Weekly_Entry__c(
                        Metric__c       = metric.Id,
                        Week_Start__c   = weekStart,
                        Value__c        = calculatedValue,
                        Previous_Value__c = previousValue,
                        Status__c       = status
                    );
                }
                toUpsert.add(entry);
                
            } catch (Exception e) {
                System.debug('Error calculating metric ' + metric.Name + ': ' + e.getMessage());
                System.debug(e.getStackTraceString());
            }
        }
        
        if (!toUpsert.isEmpty()) upsert toUpsert;
    }
    
    // ── Router — picks standard SOQL or custom calculation ───────
    private Decimal calculateMetricValue(Dashboard_Metric__c metric) {
        String agg = metric.Aggregation__c;
        
        if      (agg == 'WIN_RATE')         return calculateWinRate(metric);
        else if (agg == 'CONVERSION_RATE')  return calculateConversionRate(metric);
        else if (agg == 'AVG_DAYS')         return calculateAvgDays(metric);
        else if (agg == 'RATIO')            return calculateRatio(metric);
        else if (agg == 'STALLED_COUNT')    return calculateStalledCount(metric);
        else if (agg == 'QUOTE_RATIO')      return calculateQuoteRatio(metric);
        else if (agg == 'SUM_BY_PRODUCT')   return calculateSumByProduct(metric);
        
        // Standard SOQL aggregates: COUNT, SUM, AVG, MIN, MAX
        String soql = buildSOQL(metric);
        List<AggregateResult> results = Database.query(soql);
        if (results.isEmpty()) return 0;
        return toDecimal(results[0].get('result'), metric.Name);
    }
    
    // ── Custom aggregation methods ────────────────────────────────

    // Closed Won COUNT / total Closed COUNT * 100
    private Decimal calculateWinRate(Dashboard_Metric__c metric) {
        try {
            String obj = metric.Source_Object__c;
            String base = buildWhereClause(metric);
            
            String wonFilter   = String.isNotBlank(base)
                ? base   + ' AND StageName = \'Closed Won\''
                : 'WHERE StageName = \'Closed Won\'';
            String closedFilter = String.isNotBlank(base)
                ? base   + ' AND IsClosed = true'
                : 'WHERE IsClosed = true';
            
            List<AggregateResult> wonRes   = Database.query('SELECT COUNT(Id) result FROM ' + obj + ' ' + wonFilter);
            List<AggregateResult> totalRes = Database.query('SELECT COUNT(Id) result FROM ' + obj + ' ' + closedFilter);
            
            Decimal won   = toDecimal(wonRes.isEmpty()   ? null : wonRes[0].get('result'),   metric.Name);
            Decimal total = toDecimal(totalRes.isEmpty() ? null : totalRes[0].get('result'), metric.Name);
            
            return total > 0 ? (won / total * 100).setScale(1) : 0;
        } catch (Exception e) {
            System.debug('WIN_RATE error for ' + metric.Name + ': ' + e.getMessage());
            return 0;
        }
    }
    
    // Converted Leads / Total Leads * 100
    private Decimal calculateConversionRate(Dashboard_Metric__c metric) {
        try {
            String obj  = metric.Source_Object__c;
            String base = buildWhereClause(metric);
            
            String convertedFilter = String.isNotBlank(base)
                ? base + ' AND IsConverted = true'
                : 'WHERE IsConverted = true';
            
            List<AggregateResult> convRes  = Database.query('SELECT COUNT(Id) result FROM ' + obj + ' ' + convertedFilter);
            List<AggregateResult> totalRes = Database.query('SELECT COUNT(Id) result FROM ' + obj + (String.isNotBlank(base) ? ' ' + base : ''));
            
            Decimal converted = toDecimal(convRes.isEmpty()  ? null : convRes[0].get('result'),  metric.Name);
            Decimal total     = toDecimal(totalRes.isEmpty() ? null : totalRes[0].get('result'), metric.Name);
            
            return total > 0 ? (converted / total * 100).setScale(1) : 0;
        } catch (Exception e) {
            System.debug('CONVERSION_RATE error for ' + metric.Name + ': ' + e.getMessage());
            return 0;
        }
    }
    
    // Average days between CreatedDate and CloseDate on Closed Won
    private Decimal calculateAvgDays(Dashboard_Metric__c metric) {
        try {
            String obj  = metric.Source_Object__c;
            String base = buildWhereClause(metric);
            String filter = String.isNotBlank(base)
                ? base + ' AND StageName = \'Closed Won\''
                : 'WHERE StageName = \'Closed Won\'';
            
            List<SObject> records = Database.query(
                'SELECT CreatedDate, CloseDate FROM ' + obj + ' ' + filter + ' LIMIT 500'
            );
            if (records.isEmpty()) return 0;
            
            Decimal totalDays = 0;
            for (SObject r : records) {
                Date created = ((Datetime) r.get('CreatedDate')).date();
                Date closed  = (Date) r.get('CloseDate');
                totalDays   += created.daysBetween(closed);
            }
            return (totalDays / records.size()).setScale(1);
        } catch (Exception e) {
            System.debug('AVG_DAYS error for ' + metric.Name + ': ' + e.getMessage());
            return 0;
        }
    }
    
    // Open pipeline SUM / Closed Won SUM
    private Decimal calculateRatio(Dashboard_Metric__c metric) {
        try {
            String obj  = metric.Source_Object__c;
            String base = buildWhereClause(metric);
            
            String openFilter   = String.isNotBlank(base) ? base + ' AND IsClosed = false'              : 'WHERE IsClosed = false';
            String closedFilter = String.isNotBlank(base) ? base + ' AND StageName = \'Closed Won\''    : 'WHERE StageName = \'Closed Won\'';
            
            List<AggregateResult> openRes   = Database.query('SELECT SUM(Amount) result FROM ' + obj + ' ' + openFilter);
            List<AggregateResult> closedRes = Database.query('SELECT SUM(Amount) result FROM ' + obj + ' ' + closedFilter);
            
            Decimal openVal   = toDecimal(openRes.isEmpty()   ? null : openRes[0].get('result'),   metric.Name);
            Decimal closedVal = toDecimal(closedRes.isEmpty() ? null : closedRes[0].get('result'), metric.Name);
            
            return closedVal > 0 ? (openVal / closedVal).setScale(2) : 0;
        } catch (Exception e) {
            System.debug('RATIO error for ' + metric.Name + ': ' + e.getMessage());
            return 0;
        }
    }
    
    // Open opportunities not updated in 14+ days
    private Decimal calculateStalledCount(Dashboard_Metric__c metric) {
        try {
            String obj       = metric.Source_Object__c;
            String stalledDt = String.valueOf(Date.today().addDays(-14));
            String base      = buildWhereClause(metric);
            
            String filter = String.isNotBlank(base)
                ? base + ' AND IsClosed = false AND LastModifiedDate <= ' + stalledDt
                : 'WHERE IsClosed = false AND LastModifiedDate <= ' + stalledDt;
            
            List<AggregateResult> results = Database.query(
                'SELECT COUNT(Id) result FROM ' + obj + ' ' + filter
            );
            return toDecimal(results.isEmpty() ? null : results[0].get('result'), metric.Name);
        } catch (Exception e) {
            System.debug('STALLED_COUNT error for ' + metric.Name + ': ' + e.getMessage());
            return 0;
        }
    }
    
    // Opportunities with a non-Draft quote / total open opps * 100
    private Decimal calculateQuoteRatio(Dashboard_Metric__c metric) {
        try {
            String obj  = metric.Source_Object__c;
            String base = buildWhereClause(metric);
            String openFilter = String.isNotBlank(base)
                ? base + ' AND IsClosed = false'
                : 'WHERE IsClosed = false';
            
            List<AggregateResult> totalRes  = Database.query('SELECT COUNT(Id) result FROM ' + obj + ' ' + openFilter);
            List<AggregateResult> quotedRes = Database.query(
                'SELECT COUNT(Id) result FROM ' + obj + ' ' + openFilter
                + ' AND Id IN (SELECT OpportunityId FROM Quote WHERE Status != \'Draft\')'
            );
            
            Decimal total  = toDecimal(totalRes.isEmpty()  ? null : totalRes[0].get('result'),  metric.Name);
            Decimal quoted = toDecimal(quotedRes.isEmpty() ? null : quotedRes[0].get('result'), metric.Name);
            
            return total > 0 ? (quoted / total * 100).setScale(1) : 0;
        } catch (Exception e) {
            System.debug('QUOTE_RATIO error for ' + metric.Name + ': ' + e.getMessage());
            return 0;
        }
    }
    
    // SUM Amount on Closed Won (simplified sum-by-product)
    private Decimal calculateSumByProduct(Dashboard_Metric__c metric) {
        try {
            String obj  = metric.Source_Object__c;
            String base = buildWhereClause(metric);
            String filter = String.isNotBlank(base)
                ? base + ' AND StageName = \'Closed Won\''
                : 'WHERE StageName = \'Closed Won\'';
            
            List<AggregateResult> results = Database.query(
                'SELECT SUM(Amount) result FROM ' + obj + ' ' + filter
            );
            return toDecimal(results.isEmpty() ? null : results[0].get('result'), metric.Name);
        } catch (Exception e) {
            System.debug('SUM_BY_PRODUCT error for ' + metric.Name + ': ' + e.getMessage());
            return 0;
        }
    }
    
    // ── SOQL helpers ──────────────────────────────────────────────

    // Builds a full SOQL string for standard aggregates (COUNT, SUM, AVG, MIN, MAX)
    private String buildSOQL(Dashboard_Metric__c metric) {
        String soql = 'SELECT ' + metric.Aggregation__c
                    + '(' + metric.Source_Field__c + ') result'
                    + ' FROM ' + metric.Source_Object__c;
        String whereClause = buildWhereClause(metric);
        if (String.isNotBlank(whereClause)) soql += ' ' + whereClause;
        return soql;
    }
    
    // Parses Filter_Criteria__c JSON into a WHERE clause string (including the WHERE keyword)
    private String buildWhereClause(Dashboard_Metric__c metric) {
        if (String.isBlank(metric.Filter_Criteria__c)) return '';
        try {
            Map<String, Object> parsed     = (Map<String, Object>) JSON.deserializeUntyped(metric.Filter_Criteria__c);
            List<Object>        conditions = (List<Object>) parsed.get('conditions');
            String              logic      = (String) parsed.get('logic');
            if (logic == null) logic = 'AND';
            if (conditions == null || conditions.isEmpty()) return '';
            
            List<String> parts = new List<String>();
            for (Object c : conditions) {
                Map<String, Object> cond = (Map<String, Object>) c;
                String f  = (String) cond.get('field');
                String op = (String) cond.get('operator');
                Object v  =          cond.get('value');
                if (String.isBlank(f) || v == null || String.valueOf(v) == '') continue;
                parts.add(f + ' ' + op + ' \'' + String.escapeSingleQuotes(String.valueOf(v)) + '\'');
            }
            return parts.isEmpty() ? '' : 'WHERE ' + String.join(parts, ' ' + logic + ' ');
        } catch (Exception e) {
            System.debug('buildWhereClause error: ' + e.getMessage());
            return '';
        }
    }
    
    // ── Status calculation ────────────────────────────────────────
    private String calculateStatus(Decimal value, Decimal target, Decimal warning, Decimal danger) {
        if (target == null || target == 0) return 'Green';
        Decimal pct      = (value  / target)  * 100;
        Decimal warnPct  = warning != null ? warning : 80;
        Decimal dangerPct = danger != null ? danger  : 60;
        if (pct >= warnPct)  return 'Green';
        if (pct >= dangerPct) return 'Yellow';
        return 'Red';
    }
    
    // ── Safe decimal converter ────────────────────────────────────
    private Decimal toDecimal(Object value, String metricName) {
        if (value == null) return 0;
        try {
            if (value instanceof Decimal) return (Decimal) value;
            if (value instanceof Integer) return Decimal.valueOf((Integer) value);
            if (value instanceof Long)    return Decimal.valueOf((Long) value);
            return Decimal.valueOf(String.valueOf(value));
        } catch (Exception e) {
            System.debug('toDecimal failed for ' + metricName + ': ' + e.getMessage());
            return 0;
        }
    }
    
    // ── Week start helper ─────────────────────────────────────────
    public static Date getWeekStart(Date inputDate) {
        Datetime dt      = Datetime.newInstance(inputDate.year(), inputDate.month(), inputDate.day());
        Integer  dayNum  = Integer.valueOf(dt.format('u'));
        Integer  subtract = dayNum == 7 ? 6 : dayNum - 1;
        return inputDate.addDays(-subtract);
    }
}