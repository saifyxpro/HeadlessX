#!/bin/sh
# shellcheck shell=sh

headlessx_runtime_user="${HEADLESSX_RUNTIME_USER_NAME:-node}"
headlessx_runtime_home="${HEADLESSX_RUNTIME_HOME:-/home/node}"

headlessx_is_root() {
    [ "$(id -u)" = "0" ]
}

headlessx_prepare_dirs() {
    if ! headlessx_is_root; then
        return 0
    fi

    runtime_uid="$(id -u "$headlessx_runtime_user")"
    runtime_gid="$(id -g "$headlessx_runtime_user")"

    for dir in "$@"; do
        mkdir -p "$dir"
        find "$dir" \( ! -user "$runtime_uid" -o ! -group "$runtime_gid" \) -exec chown -h "${runtime_uid}:${runtime_gid}" {} +
    done
}

headlessx_check_readable() {
    for dir in "$@"; do
        if [ -d "$dir" ] && ! setpriv --reuid="$(id -u "$headlessx_runtime_user")" --regid="$(id -g "$headlessx_runtime_user")" --init-groups test -r "$dir" -a -x "$dir"; then
            echo "⚠️ ${dir} is not readable by ${headlessx_runtime_user}. Run: chmod -R a+rX on the host directory mounted there."
        fi
    done
}

headlessx_drop_privileges() {
    if ! headlessx_is_root; then
        return 0
    fi

    export HOME="$headlessx_runtime_home"
    export USER="$headlessx_runtime_user"
    exec setpriv --reuid="$(id -u "$headlessx_runtime_user")" --regid="$(id -g "$headlessx_runtime_user")" --init-groups "$@"
}
