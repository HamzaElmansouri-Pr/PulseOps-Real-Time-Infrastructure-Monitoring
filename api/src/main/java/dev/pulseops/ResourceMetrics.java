package dev.pulseops;

import com.sun.management.OperatingSystemMXBean;
import io.micrometer.core.instrument.Gauge;
import io.micrometer.core.instrument.MeterRegistry;
import java.io.File;
import java.lang.management.ManagementFactory;
import java.nio.file.Files;
import java.nio.file.Path;
import java.io.IOException;
import org.springframework.stereotype.Component;

@Component
class ResourceMetrics {
    private final File disk = new File(".");
    private final OperatingSystemMXBean os = ManagementFactory.getPlatformMXBean(OperatingSystemMXBean.class);

    ResourceMetrics(MeterRegistry registry) {
        Gauge.builder("pulseops.resource.ratio", this, ResourceMetrics::memory)
                .tag("resource", "memory").register(registry);
        Gauge.builder("pulseops.resource.ratio", this, m ->
                fraction(m.disk.getTotalSpace() - m.disk.getFreeSpace(), m.disk.getTotalSpace()))
                .tag("resource", "disk").register(registry);
        Gauge.builder("pulseops.resource.ratio", this, m -> {
            var heap = ManagementFactory.getMemoryMXBean().getHeapMemoryUsage();
            return fraction(heap.getUsed(), heap.getMax());
        }).tag("resource", "heap").register(registry);
    }

    static double fraction(long used, long total) {
        return total > 0 && used >= 0 && used <= total ? (double) used / total : Double.NaN;
    }

    private double memory() {
        // Linux counts reclaimable file cache as available memory.
        try (var lines = Files.lines(Path.of("/proc/meminfo"))) {
            long total = 0;
            for (String line : (Iterable<String>) lines::iterator) {
                if (line.startsWith("MemTotal:")) total = Long.parseLong(line.split("\\s+")[1]);
                if (line.startsWith("MemAvailable:") && total > 0) {
                    return fraction(total - Long.parseLong(line.split("\\s+")[1]), total);
                }
            }
        } catch (IOException | NumberFormatException ignored) {
            // Fall back to the memory visible to the JVM on other platforms.
        }
        if (os == null) return Double.NaN;
        long total = os.getTotalMemorySize();
        return fraction(total - os.getFreeMemorySize(), total);
    }
}
