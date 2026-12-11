<?php

namespace Klxm\Maps\Profile\Builtin;

use Klxm\Maps\AsMapsProfile;
use Klxm\Maps\MapsProfile;
use Klxm\Maps\MapsProfileBuilder;
use Override;

/** Contact / directions: one place, route planner, "open in map app", full screen */
#[AsMapsProfile('maps.contact', label: 'translate:maps_profile_builtin_contact', description: 'translate:maps_profile_builtin_contact_desc', priority: 10)]
final class ContactMap implements MapsProfile
{
    #[Override]
    public function configure(MapsProfileBuilder $p): void
    {
        $p->height(420)->zoom(15)->fullscreen()->locate()->mapApps()->attr('route-panel')->picker(zoom: 15);
    }
}
