package com.example.gmailauth.auth;

import java.time.Instant;

public record AppSession(String token, String userId, String displayName, Instant issuedAt) {}
