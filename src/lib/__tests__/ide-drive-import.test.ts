import assert from "node:assert";
import { isDriveIdeImportSupported } from "../ide-drive-import";

export function runIdeDriveImportTests() {
  for (const filename of [
    "main.py",
    "app.JS",
    "Main.java",
    "analysis.r",
    "solution.cpp",
    "lesson.ipynb",
    "notes.md",
    "notes.mdx",
    "input.txt",
    "data.json",
  ]) {
    assert.strictEqual(
      isDriveIdeImportSupported(filename),
      true,
      `${filename} should be importable`
    );
  }

  for (const filename of [
    "lecture.pdf",
    "archive.zip",
    "photo.png",
    "no-extension",
    ".py",
    "main.py.exe",
  ]) {
    assert.strictEqual(
      isDriveIdeImportSupported(filename),
      false,
      `${filename} should not be importable`
    );
  }
}
