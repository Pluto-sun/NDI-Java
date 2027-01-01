package com.pluto.ndi.shared.security;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.AnonymousAuthenticationFilter;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfTokenRequestAttributeHandler;

@Configuration
@EnableWebSecurity
@EnableConfigurationProperties(AuthenticationProperties.class)
class SecurityConfig {

    @Bean
    CookieCsrfTokenRepository csrfTokenRepository(AuthenticationProperties properties) {
        var repository = CookieCsrfTokenRepository.withHttpOnlyFalse();
        repository.setCookieCustomizer(cookie -> cookie.secure(properties.secureCookie()).sameSite("Lax").path("/"));
        return repository;
    }

    @Bean
    SecurityFilterChain securityFilterChain(
            HttpSecurity http,
            RestAuthenticationEntryPoint authenticationEntryPoint,
            RestAccessDeniedHandler accessDeniedHandler,
            ObjectProvider<LocalActorAuthenticationFilter> localActorAuthenticationFilter,
            ObjectProvider<ActorSessionDirectory> actorSessions,
            ObjectProvider<SystemAdminAccess> systemAdmin,
            ObjectProvider<AccountImportAccess> accountAccess,
            AuthenticationProperties properties, Environment environment,
            CookieCsrfTokenRepository csrfRepository
    ) throws Exception {
        boolean localActor = properties.mode() == AuthenticationProperties.Mode.LOCAL_ACTOR;
        if (localActor && !environment.acceptsProfiles(Profiles.of("local"))) {
            throw new IllegalStateException("开发身份模式仅允许在 local 环境启用");
        }
        http
                .sessionManagement(sessions -> sessions.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .requestCache(AbstractHttpConfigurer::disable)
                .httpBasic(AbstractHttpConfigurer::disable)
                .formLogin(AbstractHttpConfigurer::disable)
                .exceptionHandling(exceptionHandling -> exceptionHandling
                        .authenticationEntryPoint(authenticationEntryPoint)
                        .accessDeniedHandler(accessDeniedHandler))
                .authorizeHttpRequests(authorize -> authorize
                        .requestMatchers("/actuator/health", "/actuator/info").permitAll()
                        .requestMatchers("/api/v1/auth/mode", "/api/v1/auth/csrf", "/api/v1/auth/sessions").permitAll()
                        .requestMatchers("/api/v1/projects/dev/actors").access((authentication, context) ->
                                new org.springframework.security.authorization.AuthorizationDecision(localActor))
                        .requestMatchers("/api/v1/benchmarks", "/api/v1/benchmarks/**").authenticated()
                        .requestMatchers("/api/v1/formal-projects", "/api/v1/formal-projects/**",
                                "/api/v1/approvals/formal-projects", "/api/v1/approvals/formal-projects/**").authenticated()
                        .requestMatchers("/api/v1/notifications/unified/**", "/api/v1/approvals/unified/**").authenticated()
                        .requestMatchers("/api/v1/auth/**").authenticated()
                        .requestMatchers("/api/v1/feedback", "/api/v1/feedback/**").authenticated()
                        .requestMatchers(org.springframework.http.HttpMethod.GET,
                                "/api/v1/admin/operation-logs", "/api/v1/admin/operation-logs/{id}",
                                "/api/v1/admin/operation-logs/export")
                        .access((authentication, context) -> new org.springframework.security.authorization.AuthorizationDecision(
                                authentication.get().getPrincipal() instanceof ActorPrincipal actor
                                        && systemAdmin.getObject().isSystemAdministrator(actor.userId())))
                        .requestMatchers("/api/v1/admin/operation-logs", "/api/v1/admin/operation-logs/**").denyAll()
                        .requestMatchers("/api/v1/admin/feedback", "/api/v1/admin/feedback/**")
                        .access((authentication, context) -> new org.springframework.security.authorization.AuthorizationDecision(
                                authentication.get().getPrincipal() instanceof ActorPrincipal actor
                                        && systemAdmin.getObject().isSystemAdministrator(actor.userId())))
                        .requestMatchers("/api/v1/admin/users/import/**", "/api/v1/import-templates/ACCOUNTS",
                                "/api/v1/admin/import-templates/ACCOUNTS/**")
                        .access((authentication, context) -> new org.springframework.security.authorization.AuthorizationDecision(
                                authentication.get().getPrincipal() instanceof ActorPrincipal actor
                                        && accountAccess.getObject().canImportAccounts(actor.userId())))
                        .requestMatchers("/api/v1/admin/**", "/api/v1/list-columns/**", "/api/v1/import-templates/**", "/api/v1/record-deletions/**").authenticated()
                        .requestMatchers(org.springframework.http.HttpMethod.GET,
                                "/api/v1/opportunities", "/api/v1/opportunities/{id:[0-9a-fA-F-]+}",
                                "/api/v1/opportunities/national-summary", "/api/v1/opportunities/imports/template").authenticated()
                        .requestMatchers(org.springframework.http.HttpMethod.POST, "/api/v1/opportunities",
                                "/api/v1/opportunities/{id}/convert-to-project",
                                "/api/v1/opportunities/imports/preview", "/api/v1/opportunities/exports",
                                "/api/v1/opportunities/batch-delete").authenticated()
                        .requestMatchers(org.springframework.http.HttpMethod.PUT, "/api/v1/opportunities/{id}/profile").authenticated()
                        .requestMatchers("/api/v1/projects/**", "/api/v1/production/**", "/api/v1/revenue/**", "/api/v1/capability/**").authenticated()
                        .anyRequest().denyAll());
        if (localActor) {
            http.csrf(AbstractHttpConfigurer::disable);
            localActorAuthenticationFilter.ifAvailable(filter -> http.addFilterBefore(filter, AnonymousAuthenticationFilter.class));
        } else {
            http.csrf(csrf -> csrf.csrfTokenRepository(csrfRepository)
                    .csrfTokenRequestHandler(new CsrfTokenRequestAttributeHandler())
                    // 会话每次请求重新认证；仅登录、退出和改密时由认证入口轮换 CSRF，避免普通请求互相清除令牌。
                    .sessionAuthenticationStrategy(new org.springframework.security.web.authentication.session.NullAuthenticatedSessionStrategy()));
            http.addFilterBefore(new SessionAuthenticationFilter(actorSessions), AnonymousAuthenticationFilter.class);
        }
        return http.build();
    }
}
