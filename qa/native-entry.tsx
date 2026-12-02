// Standalone QA entry. Production's expo-router/entry never imports this file.
import { registerRootComponent } from 'expo';
import { useEffect, useState } from 'react';
import { ScrollView, Text, View, StyleSheet } from 'react-native';
import { runNativeSuite, type Check } from './native-suite';

function NativeEvidence() {
  const [checks, setChecks] = useState<Check[]>([]);
  const [phase, setPhase] = useState('Ejecutando');
  useEffect(() => {
    void runNativeSuite((item) => setChecks((previous) => [...previous, item]))
      .then((report) => setPhase(report.phase))
      .catch((error) => setPhase(`ERROR: ${error.message}`));
  }, []);
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Text style={styles.tag}>AQUABLOOM · QA AISLADO</Text>
      <Text style={styles.heading}>Evidencia nativa de José</Text>
      <Text>Android · SQLite y archivos reales · Datos sintéticos</Text>
      <Text accessibilityLabel={`Fase ${phase}`} style={styles.phase}>
        Fase: {phase}
      </Text>
      {checks.map((item) => (
        <View key={item.name} style={styles.check}>
          <Text
            style={{
              color: item.passed ? '#12633b' : '#ac1729',
              fontWeight: '700',
            }}
          >
            {item.passed ? 'APROBADO' : 'FALLÓ'} · {item.issues.join(', ')}
          </Text>
          <Text>{item.name}</Text>
          {item.detail ? <Text>{item.detail}</Text> : null}
        </View>
      ))}
      <Text>
        No acredita cámara/GPS físicos ni acceso a un Gateway científico real.
      </Text>
    </ScrollView>
  );
}
const styles = StyleSheet.create({
  page: { padding: 24, paddingTop: 54, gap: 16, backgroundColor: '#f3f7fb' },
  tag: { color: '#174c7d', fontWeight: '800' },
  heading: { fontSize: 26, fontWeight: '800', color: '#143251' },
  phase: { fontSize: 18, fontWeight: '700' },
  check: { backgroundColor: 'white', padding: 14, gap: 6, borderRadius: 8 },
});
registerRootComponent(NativeEvidence);
