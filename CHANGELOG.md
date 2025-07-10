# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2025-01-28

### Added

- Initial release of H.264 Video Extension for Foxglove Studio
- H.264 Video Panel component for video stream visualization
- TypeScript support with modern ES features
- PNPM package management configuration
- Comprehensive README with setup instructions
- MIT License
- ESLint configuration for code quality
- Automatic subscription to common video topics (`/camera/image_raw`, `/video/h264`)

### Changed

- Updated from example panel to H.264-specific video panel
- Enhanced tsconfig.json with proper lib configurations
- Improved panel title and description for H.264 context

### Fixed

- TypeScript build configuration for modern JavaScript features
- Missing ts-loader dependency for webpack builds
