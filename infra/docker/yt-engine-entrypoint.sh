#!/bin/sh
set -eu

# shellcheck source=runtime-user.sh
. /usr/local/lib/headlessx/runtime-user.sh

if headlessx_is_root; then
    headlessx_prepare_dirs "${YT_ENGINE_TEMP_DIR:-/app/tmp/yt-engine}"
    headlessx_drop_privileges "$0" "$@"
fi

exec "$@"
