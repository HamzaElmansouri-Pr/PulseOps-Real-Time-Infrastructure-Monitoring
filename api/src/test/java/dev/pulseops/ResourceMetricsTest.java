package dev.pulseops;

import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class ResourceMetricsTest {
    @Test
    void unavailableCapacityIsNotZeroUsage() {
        assertTrue(Double.isNaN(ResourceMetrics.fraction(0, 0)));
        assertTrue(Double.isNaN(ResourceMetrics.fraction(1, -1)));
        assertEquals(0.75, ResourceMetrics.fraction(3, 4));
    }

    @Test
    void registersResourceFractions() {
        var registry = new SimpleMeterRegistry();
        var metrics = new ResourceMetrics(registry);
        for (String key : new String[]{"heap", "memory", "disk"}) {
            double value = registry.get("pulseops.resource.ratio").tag("resource", key).gauge().value();
            assertTrue(value >= 0 && value <= 1, key);
        }
        java.lang.ref.Reference.reachabilityFence(metrics);
    }
}
