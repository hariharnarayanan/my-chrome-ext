package com.example.gmailauth.auth;

import jakarta.validation.Valid;
import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.server.ResponseStatusException;

@Controller
public class AuthController {
  private final AuthService authService;

  public AuthController(AuthService authService) {
    this.authService = authService;
  }

  @GetMapping("/")
  public String home() {
    return "redirect:/login";
  }

  @GetMapping("/login")
  public String loginPage(
      @RequestParam(required = false) String redirectUri,
      @RequestParam(required = false) String state,
      Model model) {
    LoginForm form = new LoginForm();
    form.setRedirectUri(redirectUri == null ? "" : redirectUri);
    form.setState(state == null ? "" : state);
    model.addAttribute("loginForm", form);
    model.addAttribute("demoUsername", "demo");
    model.addAttribute("demoPassword", "change-me");
    return "login";
  }

  @PostMapping("/login")
  public String loginSubmit(
      @Valid @ModelAttribute("loginForm") LoginForm form,
      BindingResult bindingResult,
      Model model) {
    if (bindingResult.hasErrors()) {
      model.addAttribute("demoUsername", "demo");
      model.addAttribute("demoPassword", "change-me");
      return "login";
    }

    AppSession session = authService.authenticate(form.getUsername(), form.getPassword());
    if (session == null) {
      model.addAttribute("loginError", "Invalid credentials.");
      model.addAttribute("demoUsername", "demo");
      model.addAttribute("demoPassword", "change-me");
      return "login";
    }

    if (hasText(form.getRedirectUri())) {
      return "redirect:" + buildRedirectUri(form.getRedirectUri(), form.getState(), session.token());
    }

    model.addAttribute("session", session);
    return "login-success";
  }

  @PostMapping("/api/login")
  public ResponseEntity<?> apiLogin(@Valid @RequestBody ApiLoginRequest request) {
    AppSession session = authService.authenticate(request.username(), request.password());
    if (session == null) {
      return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
          .body(Map.of("error", "invalid_credentials"));
    }

    return ResponseEntity.ok(session);
  }

  @GetMapping("/api/me")
  public ResponseEntity<?> me(@RequestHeader(name = "Authorization", required = false) String authorization) {
    String token = extractBearerToken(authorization);
    AppSession session = authService.findByToken(token);

    if (session == null) {
      return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
          .body(Map.of("error", "invalid_token"));
    }

    return ResponseEntity.ok(
        Map.of(
            "userId", session.userId(),
            "displayName", session.displayName(),
            "issuedAt", session.issuedAt().toString()));
  }

  @PostMapping("/api/logout")
  public ResponseEntity<?> logout(
      @RequestHeader(name = "Authorization", required = false) String authorization) {
    String token = extractBearerToken(authorization);

    if (!hasText(token)) {
      return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
          .body(Map.of("error", "invalid_token"));
    }

    authService.revoke(token);
    return ResponseEntity.ok(Map.of("ok", true));
  }

  private String buildRedirectUri(String redirectUri, String state, String token) {
    URI baseUri = URI.create(redirectUri);
    String delimiter = hasText(baseUri.getQuery()) ? "&" : "?";
    String encodedToken = urlEncode(token);
    String encodedState = urlEncode(state == null ? "" : state);
    return redirectUri + delimiter + "token=" + encodedToken + "&state=" + encodedState;
  }

  private String extractBearerToken(String authorization) {
    if (!hasText(authorization) || !authorization.startsWith("Bearer ")) {
      return null;
    }

    return authorization.substring("Bearer ".length()).trim();
  }

  private String urlEncode(String value) {
    return URLEncoder.encode(value, StandardCharsets.UTF_8);
  }

  private boolean hasText(String value) {
    return value != null && !value.isBlank();
  }
}
