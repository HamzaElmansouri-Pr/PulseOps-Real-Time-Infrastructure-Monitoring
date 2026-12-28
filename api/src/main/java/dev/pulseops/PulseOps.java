package dev.pulseops;

import java.net.URI;
import java.util.List;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
@org.springframework.scheduling.annotation.EnableAsync
@EnableConfigurationProperties(PulseOps.Settings.class)
public class PulseOps {
    public static void main(String[] args) {
        SpringApplication.run(PulseOps.class, args);
    }

    @ConfigurationProperties("pulse")
    record Settings(List<Target> targets) {}

    record Target(String name, URI url, String publicName) {
        Target {
            if (name == null || name.isBlank() || url == null || url.getHost() == null
                    || url.getUserInfo() != null || !List.of("http", "https").contains(url.getScheme())) {
                throw new IllegalArgumentException("Each monitor needs a name and HTTP(S) URL without credentials");
            }
        }
    }
}
