import { StyleSheet, Text, View } from "react-native";

import { ReadingGrid } from "@/components/diagnostics/ReadingGrid";
import { glanceableStatus, topFault } from "@/modules/diagnostics/alerts/evaluate";
import { NEVER_CONTROLS } from "@/modules/diagnostics/purpose";
import type { Thresholds, VehicleSample } from "@/modules/diagnostics/types";

const STATUS_COLOR = {
  ok: "#1F6B4A",
  info: "#315E8C",
  warning: "#8A5A00",
  critical: "#8C2F2F",
} as const;

export function GlanceableStatus({
  sample,
  thresholds,
}: {
  sample: VehicleSample;
  thresholds: Thresholds;
}) {
  const status = glanceableStatus(sample, thresholds);
  const fault = topFault(sample);
  return (
    <View style={styles.screen}>
      <Text style={styles.kicker}>Vehicle moving</Text>
      <Text style={[styles.status, { color: STATUS_COLOR[status.severity] }]}>{status.label}</Text>
      <Text style={styles.safety}>{NEVER_CONTROLS}</Text>
      <Text style={styles.passive}>Glanceable status only. Controls return when the vehicle is parked.</Text>
      <ReadingGrid sample={sample} large />
      {fault ? (
        <Text style={styles.fault} numberOfLines={2}>
          {fault.code} · {fault.description}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 120,
    gap: 12,
    backgroundColor: "#FFFFFF",
  },
  kicker: {
    fontSize: 13,
    letterSpacing: 0.4,
    textTransform: "uppercase",
    color: "#5C6B64",
  },
  status: {
    fontSize: 56,
    fontWeight: "700",
  },
  safety: {
    fontSize: 16,
    lineHeight: 22,
    color: "#12211B",
  },
  passive: {
    fontSize: 15,
    lineHeight: 21,
    color: "#5C6B64",
  },
  fault: {
    fontSize: 16,
    lineHeight: 22,
    color: "#12211B",
  },
});
