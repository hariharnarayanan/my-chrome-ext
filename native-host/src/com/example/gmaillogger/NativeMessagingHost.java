package com.example.gmaillogger;

import java.io.ByteArrayOutputStream;
import java.io.EOFException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardOpenOption;
import java.time.Instant;

public final class NativeMessagingHost {
  private NativeMessagingHost() {}

  public static void main(String[] args) throws IOException {
    Path logPath = resolveLogPath();

    try {
      Files.createDirectories(logPath.getParent());
      String requestJson = readNativeMessage(System.in);
      appendLogLine(logPath, requestJson);

      String responseJson =
          "{\"ok\":true,\"message\":\"Logged request to "
              + escapeJson(logPath.toString())
              + "\"}";
      writeNativeMessage(System.out, responseJson);
    } catch (Exception error) {
      String responseJson =
          "{\"ok\":false,\"error\":\"" + escapeJson(error.getMessage()) + "\"}";
      writeNativeMessage(System.out, responseJson);
    }
  }

  private static Path resolveLogPath() {
    String configuredPath = System.getenv("GMAIL_LOGGER_PATH");

    if (configuredPath != null && !configuredPath.isBlank()) {
      return Paths.get(configuredPath).toAbsolutePath().normalize();
    }

    Path repoRoot = Paths.get(System.getProperty("user.dir")).toAbsolutePath().normalize();
    return repoRoot.resolve("native-host").resolve("logs").resolve("gmail-messages.jsonl");
  }

  private static String readNativeMessage(InputStream inputStream) throws IOException {
    byte[] lengthBytes = readExactly(inputStream, 4);
    int messageLength =
        (lengthBytes[0] & 0xFF)
            | ((lengthBytes[1] & 0xFF) << 8)
            | ((lengthBytes[2] & 0xFF) << 16)
            | ((lengthBytes[3] & 0xFF) << 24);

    if (messageLength <= 0) {
      throw new EOFException("Chrome did not send a valid native message.");
    }

    byte[] messageBytes = readExactly(inputStream, messageLength);
    return new String(messageBytes, StandardCharsets.UTF_8);
  }

  private static void writeNativeMessage(OutputStream outputStream, String json) throws IOException {
    byte[] messageBytes = json.getBytes(StandardCharsets.UTF_8);
    byte[] lengthBytes = new byte[4];
    int messageLength = messageBytes.length;

    lengthBytes[0] = (byte) (messageLength & 0xFF);
    lengthBytes[1] = (byte) ((messageLength >> 8) & 0xFF);
    lengthBytes[2] = (byte) ((messageLength >> 16) & 0xFF);
    lengthBytes[3] = (byte) ((messageLength >> 24) & 0xFF);

    outputStream.write(lengthBytes);
    outputStream.write(messageBytes);
    outputStream.flush();
  }

  private static byte[] readExactly(InputStream inputStream, int byteCount) throws IOException {
    ByteArrayOutputStream outputStream = new ByteArrayOutputStream(byteCount);
    byte[] buffer = new byte[Math.min(4096, byteCount)];

    while (outputStream.size() < byteCount) {
      int remaining = byteCount - outputStream.size();
      int read = inputStream.read(buffer, 0, Math.min(buffer.length, remaining));

      if (read < 0) {
        throw new EOFException("Unexpected end of native message stream.");
      }

      outputStream.write(buffer, 0, read);
    }

    return outputStream.toByteArray();
  }

  private static void appendLogLine(Path logPath, String requestJson) throws IOException {
    String line =
        "{\"receivedAt\":\""
            + Instant.now()
            + "\",\"payload\":"
            + requestJson
            + "}\n";

    Files.writeString(
        logPath,
        line,
        StandardCharsets.UTF_8,
        StandardOpenOption.CREATE,
        StandardOpenOption.APPEND);
  }

  private static String escapeJson(String value) {
    if (value == null) {
      return "";
    }

    return value
        .replace("\\", "\\\\")
        .replace("\"", "\\\"")
        .replace("\n", "\\n")
        .replace("\r", "\\r");
  }
}
