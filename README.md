# Overview

This web client app project was bootstrapped with [React Js](https://reactjs.org/docs/getting-started.html).

# Requirements

* [Git](https://git-scm.com/) version >= 2.0.0
* [NodeJS](https://nodejs.org/en/download/package-manager/) version 26.15.0
* [Yarn](https://yarnpkg.com/lang/en/docs/install/#debian-stable) version == 1.22.x

> The `node:26.x` Docker images used by `distribution/docker-compose.yml` don't include Yarn. To install dependencies inside the container, run `make install-npm-therapist` from `distribution`; it runs Yarn through `npx --yes yarn@1.22.22`.

# Installation

1. Navigate to project root directory

    ```bash
    cd ~/dev/docker-projects/hiv/therapist-web-app
    ```

2. Run yarn to install node packages

    ```bash
    yarn install
    ```

3. start your web client

    ```bash
    yarn start
    ```
# Code check styles `ESLint`

* Overall check styles

    ```bash
    yarn lint
    ```
# Label Translation

Please have a look at [Platform Label Translation](https://git.web-essentials.asia/hiv-tra-20/admin-service#platform-label-translation)
