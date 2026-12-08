import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { ReadingGrid } from "@/components/diagnostics/ReadingGrid";
import { useDiagnostics } from "@/modules/diagnostics/DiagnosticsProvider";
import { BLUETOOTH_PURPOSE, NEVER_CONTROLS, NOTIFICATION_PURPOSE } from "@/modules/diagnostics/purpose";
import { celsiusToFahrenheit, fahrenheitToCelsius } from "@/modules/diagnostics/units";

export function ParkedDiagnostics() {
  const diagnostics = useDiagnostics();
  const sample = diagnostics.sample;
  const faults = [...(sample?.storedCodes ?? []), ...(sample?.pendingCodes ?? [])];
  const coolantF = celsiusToFahrenheit(diagnostics.thresholds.maxCoolantTempC);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={styles.kicker}>Parked · demo works without hardware</Text>
      <Text style={styles.title}>Diagnostics</Text>
      <Text style={styles.safety}>{NEVER_CONTROLS}</Text>
      <Text style={styles.body}>
        Readings and fault codes stay on this phone. There is no account, no tracking, and no remote push.
      </Text>

      {sample ? <ReadingGrid sample={sample} /> : <Text style={styles.body}>Starting demo data…</Text>}

      <Text style={styles.section}>Fault codes</Text>
      {faults.length === 0 ? (
        <Text style={styles.body}>No stored or pending codes in this reading.</Text>
      ) : (
        faults.map((fault) => (
          <View key={`${fault.status}:${fault.code}`} style={styles.card}>
            <Text style={styles.cardTitle}>
              {fault.code} · {fault.status} · {fault.severity}
            </Text>
            <Text style={styles.body}>{fault.description}</Text>
          </View>
        ))
      )}

      <Text style={styles.section}>Alert thresholds</Text>
      <Stepper
        label={`Coolant alert at ${coolantF}°F`}
        onDecrease={() =>
          diagnostics.setThresholds({
            ...diagnostics.thresholds,
            maxCoolantTempC: fahrenheitToCelsius(coolantF - 5),
          })
        }
        onIncrease={() =>
          diagnostics.setThresholds({
            ...diagnostics.thresholds,
            maxCoolantTempC: fahrenheitToCelsius(coolantF + 5),
          })
        }
      />
      <Stepper
        label={`Battery alert at ${diagnostics.thresholds.minBatteryVoltageV.toFixed(1)} V`}
        onDecrease={() =>
          diagnostics.setThresholds({
            ...diagnostics.thresholds,
            minBatteryVoltageV: diagnostics.thresholds.minBatteryVoltageV - 0.1,
          })
        }
        onIncrease={() =>
          diagnostics.setThresholds({
            ...diagnostics.thresholds,
            minBatteryVoltageV: diagnostics.thresholds.minBatteryVoltageV + 0.1,
          })
        }
      />

      <Text style={styles.section}>On-device alerts</Text>
      <Text style={styles.body}>{NOTIFICATION_PURPOSE}</Text>
      <Button
        label={diagnostics.alertsEnabled ? "On-device alerts are on" : "Enable on-device alerts"}
        onPress={diagnostics.enableAlerts}
      />

      <Text style={styles.section}>Demo</Text>
      <Text style={styles.body}>
        Demo mode is the review path. A driving preview hides these controls for a few seconds, then parks again.
      </Text>
      <Button label="Preview the driving view" onPress={diagnostics.previewDrive} />
      <Button label="Show sample faults" onPress={diagnostics.showSampleFaults} />
      {diagnostics.demoPhase === "fault" ? (
        <Button label="Clear sample faults" onPress={diagnostics.clearSampleFaults} />
      ) : null}

      <Text style={styles.section}>Bluetooth adapter</Text>
      <Text style={styles.body}>{BLUETOOTH_PURPOSE}</Text>
      {diagnostics.source === "ble" ? <Text style={styles.body}>Connected to an adapter.</Text> : null}
      <Button
        label={diagnostics.scanning ? "Scanning…" : "Scan for an adapter"}
        onPress={diagnostics.scan}
      />
      {diagnostics.devices.map((device) => (
        <Button key={device.id} label={`Pair ${device.label}`} onPress={() => diagnostics.connect(device.id)} />
      ))}
      {diagnostics.source === "ble" ? <Button label="Return to demo" onPress={diagnostics.useDemo} /> : null}
      {diagnostics.message ? <Text style={styles.body}>{diagnostics.message}</Text> : null}

      <Text style={styles.section}>Alert history</Text>
      {diagnostics.history.length === 0 ? (
        <Text style={styles.body}>No alerts yet.</Text>
      ) : (
        diagnostics.history.slice(0, 12).map((alert) => (
          <View key={alert.id} style={styles.card}>
            <Text style={styles.cardTitle}>
              {alert.title} · {alert.severity}
            </Text>
            <Text style={styles.body}>{alert.detail}</Text>
          </View>
        ))
      )}
    </ScrollView>
  );
}

function Stepper({
  label,
  onDecrease,
  onIncrease,
}: {
  label: string;
  onDecrease: () => void;
  onIncrease: () => void;
}) {
  return (
    <View style={styles.stepper}>
      <Text style={styles.body}>{label}</Text>
      <View style={styles.stepperButtons}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Decrease ${label}`} onPress={onDecrease} style={styles.step}>
          <Text style={styles.stepText}>−</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`Increase ${label}`} onPress={onIncrease} style={styles.step}>
          <Text style={styles.stepText}>+</Text>
        </Pressable>
      </View>
    </View>
  );
}

function Button({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.button}>
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 140,
    gap: 10,
  },
  kicker: {
    fontSize: 13,
    letterSpacing: 0.3,
    textTransform: "uppercase",
    color: "#5C6B64",
  },
  title: {
    fontSize: 32,
    fontWeight: "700",
    color: "#12211B",
  },
  section: {
    marginTop: 12,
    fontSize: 18,
    fontWeight: "600",
    color: "#12211B",
  },
  safety: {
    fontSize: 16,
    lineHeight: 22,
    color: "#12211B",
  },
  body: {
    fontSize: 15,
    lineHeight: 21,
    color: "#3E4B46",
  },
  card: {
    borderRadius: 14,
    backgroundColor: "#F4F7F5",
    padding: 12,
    gap: 4,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: "#12211B",
  },
  button: {
    backgroundColor: "#1F6B4A",
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  buttonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "600",
  },
  stepper: {
    gap: 8,
  },
  stepperButtons: {
    flexDirection: "row",
    gap: 8,
  },
  step: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: "#E4EEE8",
    alignItems: "center",
    justifyContent: "center",
  },
  stepText: {
    fontSize: 22,
    color: "#12211B",
  },
});
