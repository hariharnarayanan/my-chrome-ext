package com.example.gmailauth.auth;

import jakarta.validation.constraints.NotBlank;

public class LoginForm {
  @NotBlank
  private String username;

  @NotBlank
  private String password;

  private String redirectUri;
  private String state;

  public String getUsername() {
    return username;
  }

  public void setUsername(String username) {
    this.username = username;
  }

  public String getPassword() {
    return password;
  }

  public void setPassword(String password) {
    this.password = password;
  }

  public String getRedirectUri() {
    return redirectUri;
  }

  public void setRedirectUri(String redirectUri) {
    this.redirectUri = redirectUri;
  }

  public String getState() {
    return state;
  }

  public void setState(String state) {
    this.state = state;
  }
}
