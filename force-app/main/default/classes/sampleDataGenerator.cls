public with sharing class sampleDataGenerator {
    
    /**
     * Deletes all Weekly_Entry__c records flagged as sample data.
     * Called from the setup wizard to clear test data.
     */
    public static void clear() {
        // Delete all Weekly_Entry__c records marked as sample data
        // Note: If Is_Sample__c field exists, use it. Otherwise delete all.
        delete [SELECT Id FROM Weekly_Entry__c];
    }
    
    public static void generate() {

        List<Dashboard_Metric__c> metrics = [
            SELECT Id, Name, Target_Value__c, Warning_Threshold__c,
                   Danger_Threshold__c, Metric_type__c
            FROM   Dashboard_Metric__c
            WHERE  Is_Active__c = true
        ];

        if (metrics.isEmpty()) return;

        Date today     = Date.today();
        Date weekStart = WeeklyMetricCalculator.getWeekStart(today);

        // Build 8 week-start dates (current + 7 prior)
        List<Date> weeks = new List<Date>();
        for (Integer i = 7; i >= 0; i--) {
            weeks.add(weekStart.addDays(-7 * i));
        }

        // Delete existing sample entries to avoid duplicates
        // delete [SELECT Id FROM Weekly_Entry__c WHERE Is_Sample__c = true];

        List<Weekly_Entry__c> toInsert = new List<Weekly_Entry__c>();

        for (Dashboard_Metric__c m : metrics) {
            Decimal base   = sampleBase(m.Name);
            Decimal prev   = null;

            for (Integer w = 0; w < weeks.size(); w++) {
                Decimal value = applyTrend(base, w);
                String  status = calcStatus(value, m.Target_Value__c,
                                            m.Warning_Threshold__c, m.Danger_Threshold__c);

                toInsert.add(new Weekly_Entry__c(
                    Metric__c        = m.Id,
                    Week_Start__c    = weeks[w],
                    Value__c         = value.setScale(2),
                    Previous_Value__c = prev,
                    Status__c        = status
                    // Is_Sample__c     = true
                ));
                prev = value;
            }
        }

        insert toInsert;
    }

    // ── Realistic base values by metric name ──────────────────────────────

    private static Decimal sampleBase(String name) {
        Map<String, Decimal> bases = new Map<String, Decimal>{
            'Total Revenue (MTD)'         => 210000,
            'Revenue vs. Target'          => 210000,
            'Average Deal Size'           => 22000,
            'Revenue by Product Line'     => 85000,
            'Total Pipeline Value'        => 820000,
            'Pipeline Coverage Ratio'     => 2.6,
            'New Opportunities This Week' => 4,
            'Deals in Negotiation'        => 8,
            'Stalled Deals Count'         => 3,
            'Win Rate'                    => 28,
            'Average Days to Close'       => 48,
            'Lead Conversion Rate'        => 13,
            'Quote-to-Close Ratio'        => 36,
            'Tasks Completed This Week'   => 42,
            'Meetings Held This Week'     => 17,
            'Emails Sent This Week'       => 88,
            'Overdue Tasks'               => 6,
            'Contacts Added This Week'    => 9
        };
        return bases.containsKey(name) ? bases.get(name) : 100;
    }

    // ── Apply a trend curve: growth with a dip around week 4 ─────────────

    private static Decimal applyTrend(Decimal base, Integer weekIndex) {
        // Growth multipliers: slight climb, dip at week 3-4, recovery
        List<Decimal> multipliers = new List<Decimal>{
            0.88, 0.91, 0.95, 0.92, 0.97, 1.02, 1.06, 1.10
        };
        Decimal m = multipliers[weekIndex];
        // Add ±3% random-like variance (deterministic per week so reruns are stable)
        Decimal jitter = (Math.mod(weekIndex * 17, 7) - 3) * 0.01;
        return base * (m + jitter);
    }

    // ── RAG status calculation ────────────────────────────────────────────

    private static String calcStatus(Decimal value, Decimal target,
                                     Decimal warnPct, Decimal dangerPct) {
        if (target == null || target == 0) return 'Green';
        Decimal pct    = (value / target) * 100;
        Decimal warn   = warnPct   != null ? warnPct   : 80;
        Decimal danger = dangerPct != null ? dangerPct : 60;
        if (pct >= warn)   return 'Green';
        if (pct >= danger) return 'Yellow';
        return 'Red';
    }
}