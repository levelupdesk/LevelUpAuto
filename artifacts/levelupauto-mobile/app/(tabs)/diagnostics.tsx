import { ActivityIndicator, StyleSheet, View } from "react-native";

import { GlanceableStatus } from "@/components/diagnostics/GlanceableStatus";
import { ParkedDiagnostics } from "@/components/diagnostics/ParkedDiagnostics";
import { useDiagnostics } from "@/modules/diagnostics/DiagnosticsProvider";

export default function DiagnosticsScreen() {
  const diagnostics = useDiagnostics();
  if (!diagnostics.ready || !diagnostics.sample) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator />
      </View>
    );
  }
  if (diagnostics.moving) {
    return <GlanceableStatus sample={diagnostics.sample} thresholds={diagnostics.thresholds} />;
  }
  return <ParkedDiagnostics />;
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});
