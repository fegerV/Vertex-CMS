<?php

namespace Database\Seeders;

use App\Models\Page;
use App\Models\Role;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

/**
 * Fixture for the Playwright builder check (tests/e2e).
 *
 * It grants the demo admin the full admin role and creates one published page
 * with a small section tree, so the browser test can open the builder and edit
 * a real block. Do not run it on a production database.
 */
class BuilderE2eSeeder extends Seeder
{
    public function run(): void
    {
        $adminRole = Role::query()->where('slug', 'admin')->firstOrFail();

        $user = User::query()->firstOrCreate(
            ['email' => 'admin@example.com'],
            [
                'name' => 'Admin',
                'password' => Hash::make('password'),
                'status' => 'active',
            ]
        );
        $user->roles()->sync([$adminRole->id]);

        Page::query()->updateOrCreate(
            ['slug' => 'e2e-builder'],
            [
                'title' => 'E2E Builder Page',
                'uri' => '/e2e-builder',
                'status' => 'published',
                'template' => 'page',
                'published_at' => now()->subMinute(),
                'custom_fields_json' => [],
                'content_json' => [
                    'version' => '1.0',
                    'layout' => 'default',
                    'sections' => [
                        [
                            'id' => 'e2e-section-hero',
                            'settings' => [
                                'padding_top' => 56,
                                'padding_bottom' => 56,
                            ],
                            'blocks' => [
                                [
                                    'id' => 'e2e-block-heading',
                                    'type' => 'heading',
                                    'settings' => [
                                        'level' => 'h1',
                                        'text' => 'E2E heading',
                                    ],
                                ],
                            ],
                        ],
                        [
                            'id' => 'e2e-section-copy',
                            'settings' => [
                                'padding_top' => 24,
                                'padding_bottom' => 24,
                            ],
                            'blocks' => [
                                [
                                    'id' => 'e2e-block-text',
                                    'type' => 'text',
                                    'settings' => [
                                        'content' => 'E2E body copy',
                                    ],
                                ],
                            ],
                        ],
                    ],
                ],
            ]
        );
    }
}
