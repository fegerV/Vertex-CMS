<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AdminPagesIndexTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seedCore();
        $this->markApplicationAsInstalled();
    }

    public function test_admin_pages_index_renders_with_paginator_links(): void
    {
        $admin = $this->makeUserWithRole('admin');

        $this->createPage([
            'title' => 'Кофейня',
            'slug' => 'coffee',
            'uri' => '/coffee',
        ]);

        $response = $this->actingAs($admin)->get('/admin/pages');

        $response->assertOk();
        $response->assertSee('Кофейня');
        $response->assertSee('Создать страницу');
    }

    public function test_builder_page_uses_the_full_screen_layout(): void
    {
        $admin = $this->makeUserWithRole('admin');
        $page = $this->createPage([
            'title' => 'Лендинг',
            'slug' => 'landing',
            'uri' => '/landing',
            'content_json' => [
                'version' => '1.0',
                'layout' => 'default',
                'sections' => [],
            ],
        ]);

        $response = $this->actingAs($admin)->get(route('admin.pages.builder', $page));

        $response->assertOk();
        $response->assertSee('vc-admin-body-builder', false);
        $response->assertSee('vc-page-wrap-builder', false);
    }
}
