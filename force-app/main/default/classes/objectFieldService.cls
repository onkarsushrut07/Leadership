public with sharing class objectFieldService {
     @AuraEnabled(cacheable=true)
    public static List<FieldWrapper> getFields(String objectName) {
        if (String.isBlank(objectName)) return new List<FieldWrapper>();
 
        List<FieldWrapper> result = new List<FieldWrapper>();
 
        try {
            Schema.SObjectType objType = Schema.getGlobalDescribe().get(objectName);
            if (objType == null) {
                throw new AuraHandledException('Object not found: ' + objectName);
            }
 
            Map<String, Schema.SObjectField> fieldMap =
                objType.getDescribe().fields.getMap();
 
            for (String fieldName : fieldMap.keySet()) {
                Schema.DescribeFieldResult f = fieldMap.get(fieldName).getDescribe();
 
                // Only include filterable fields
                if (!f.isFilterable()) continue;
 
                result.add(new FieldWrapper(
                    f.getLabel(),
                    f.getName(),
                    f.getType().name(),
                    f.isNillable(),
                    f.getLength()
                ));
            }
 
            result.sort();
 
        } catch (AuraHandledException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new AuraHandledException(
                'Could not load fields for ' + objectName + ': ' + ex.getMessage()
            );
        }
 
        return result;
    }
 
    /**
     * Returns fields grouped by type — useful if the UI wants to show
     * type-specific sections (e.g. Currency fields, Date fields etc.)
     *
     * @param objectName  API name of the sObject
     * @return            List of FieldTypeGroup, each with a type label and its fields
     */
    @AuraEnabled(cacheable=true)
    public static List<FieldTypeGroup> getFieldsGroupedByType(String objectName) {
        if (String.isBlank(objectName)) return new List<FieldTypeGroup>();
 
        // Get all fields first
        List<FieldWrapper> allFields = getFields(objectName);
 
        // Group by type
        Map<String, List<FieldWrapper>> grouped = new Map<String, List<FieldWrapper>>();
        for (FieldWrapper fw : allFields) {
            if (!grouped.containsKey(fw.fieldType)) {
                grouped.put(fw.fieldType, new List<FieldWrapper>());
            }
            grouped.get(fw.fieldType).add(fw);
        }
 
        // Build result in a readable order
        List<String> typeOrder = new List<String>{
            'CURRENCY', 'DOUBLE', 'INTEGER', 'PERCENT',
            'STRING', 'TEXTAREA', 'PICKLIST', 'MULTIPICKLIST',
            'BOOLEAN', 'DATE', 'DATETIME',
            'REFERENCE', 'ID'
        };
 
        List<FieldTypeGroup> result = new List<FieldTypeGroup>();
 
        // Add known types in order first
        for (String t : typeOrder) {
            if (grouped.containsKey(t)) {
                result.add(new FieldTypeGroup(t, grouped.get(t)));
                grouped.remove(t);
            }
        }
 
        // Add any remaining types alphabetically
        List<String> remaining = new List<String>(grouped.keySet());
        remaining.sort();
        for (String t : remaining) {
            result.add(new FieldTypeGroup(t, grouped.get(t)));
        }
 
        return result;
    }
 
    // ─────────────────────────────────────────────────────────────
    //  INNER CLASSES
    // ─────────────────────────────────────────────────────────────
 
    public class FieldWrapper implements Comparable {
        @AuraEnabled public String  label      { get; set; }  // Human-readable label
        @AuraEnabled public String  value      { get; set; }  // API name — used as combobox value
        @AuraEnabled public String  fieldType  { get; set; }  // e.g. CURRENCY, STRING, DATE
        @AuraEnabled public Boolean isNillable { get; set; }  // Whether field can be null
        @AuraEnabled public Integer fieldLength{ get; set; }  // Max length (for strings)
 
        public FieldWrapper(String label, String value, String fieldType,
                            Boolean isNillable, Integer fieldLength) {
            this.label       = label;
            this.value       = value;
            this.fieldType   = fieldType;
            this.isNillable  = isNillable;
            this.fieldLength = fieldLength;
        }
 
        // Sort alphabetically by label
        public Integer compareTo(Object other) {
            return this.label.compareTo(((FieldWrapper) other).label);
        }
    }
 
    public class FieldTypeGroup {
        @AuraEnabled public String             typeLabel { get; set; }
        @AuraEnabled public List<FieldWrapper> fields    { get; set; }
 
        public FieldTypeGroup(String typeLabel, List<FieldWrapper> fields) {
            this.typeLabel = typeLabel;
            this.fields    = fields;
        }
    }
}
 