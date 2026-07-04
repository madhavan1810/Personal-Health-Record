import React from 'react';
import { Document, Page, Text, View, StyleSheet } from '@react-pdf/renderer';
import type { DocumentProps } from '@react-pdf/renderer';

const styles = StyleSheet.create({
  page: { padding: 40, fontFamily: 'Helvetica' },
  header: { marginBottom: 20, borderBottomWidth: 2, borderBottomColor: '#1E2035', paddingBottom: 10 },
  title: { fontSize: 24, fontWeight: 'bold', color: '#1E2035' },
  subtitle: { fontSize: 12, color: '#9898B8', marginTop: 5 },
  section: { marginVertical: 10 },
  sectionTitle: { fontSize: 14, fontWeight: 'bold', marginBottom: 5, color: '#4A90D9', textTransform: 'uppercase' },
  text: { fontSize: 11, lineHeight: 1.5, color: '#1E2035' },
  footer: { position: 'absolute', bottom: 30, left: 40, right: 40, textAlign: 'center', fontSize: 10, color: '#9898B8', borderTopWidth: 1, borderTopColor: '#EEF0F5', paddingTop: 10 }
});

export const RecordPDF = ({ record, patient, contentObj }: { record: any, patient: any, contentObj: any }): React.ReactElement<DocumentProps> => (
  <Document>
    <Page size="A4" style={styles.page}>
      <View style={styles.header}>
        <Text style={styles.title}>Medical Record</Text>
        <Text style={styles.subtitle}>Patient: {patient.firstName} {patient.lastName} (MRN: {patient.mrn})</Text>
        <Text style={styles.subtitle}>Date: {new Date(record.createdAt).toLocaleDateString()} | Type: {record.recordType}</Text>
        <Text style={styles.subtitle}>Author: {record.doctor?.email ?? 'Unknown'}</Text>
      </View>

      {record.recordType === 'SOAP_NOTE' && contentObj ? (
        <View>
          {['subjective', 'objective', 'assessment', 'plan'].map(section => (
            contentObj[section] ? (
              <View key={section} style={styles.section}>
                <Text style={styles.sectionTitle}>{section}</Text>
                <Text style={styles.text}>{contentObj[section].replace(/<[^>]+>/g, '')}</Text>
              </View>
            ) : null
          ))}
        </View>
      ) : record.recordType === 'PROGRESS_NOTE' && contentObj ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Progress Note</Text>
          <Text style={styles.text}>{contentObj.note?.replace(/<[^>]+>/g, '') || 'No content'}</Text>
        </View>
      ) : (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Content</Text>
          <Text style={styles.text}>{typeof contentObj === 'string' ? contentObj : JSON.stringify(contentObj)}</Text>
        </View>
      )}

      <View style={styles.footer}>
        <Text>MediSafe CHR - Generated on {new Date().toLocaleString()}</Text>
      </View>
    </Page>
  </Document>
);
