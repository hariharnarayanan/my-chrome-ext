package com.example.gmailauth.auth;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
public class AuthService {
  private final String configuredUsername;
  private final String configuredPassword;
  private final Map<String, AppSession> sessions = new ConcurrentHashMap<>();

  public AuthService(
      @Value("${app.auth.demo-username}") String configuredUsername,
      @Value("${app.auth.demo-password}") String configuredPassword) {
    this.configuredUsername = configuredUsername;
    this.configuredPassword = configuredPassword;
  }

  public AppSession authenticate(String username, String password) {
    if (!configuredUsername.equals(username) || !configuredPassword.equals(password)) {
      return null;
    }

    String token = UUID.randomUUID().toString();
    AppSession session = new AppSession(token, configuredUsername, "Demo User", Instant.now());
    sessions.put(token, session);
    return session;
  }

  public AppSession findByToken(String token) {
    if (token == null || token.isBlank()) {
      return null;
    }

    return sessions.get(token);
  }

  public void revoke(String token) {
    if (token == null || token.isBlank()) {
      return;
    }

    sessions.remove(token);
  }
}
