var spawner = require('spawner');
var silos = require('silos');
var cache = require('cache');

var status = {
    report_interval: 20,
    sample_interval: 100,   // telemetry snapshot every this many ticks
    samples_kept: 12,

    roles: ['all_rounder', 'harvester', 'carrier', 'upgrader', 'builder', 'repairer', 'soldier', 'healer', 'scout', 'entourage'],

    target_for_role: function(spawn, level, role){
        var current_standards = spawner.levels[level];

        if(role == 'harvester') return spawner.harvester_target(spawn, level);
        if(role == 'carrier') return spawner.carrier_target(spawn, level);
        if(role == 'upgrader') return current_standards.upgrader_count;
        if(role == 'builder') return current_standards.builder_count;
        if(role == 'repairer') return current_standards.repairer_count;
        if(role == 'soldier') return current_standards.soldier_count;
        if(role == 'healer') return current_standards.healer_count;
        return '-';
    },

    lowest_ticks_to_live: function(role){
        var living = _.filter(cache.creeps_of_role(role), (creep) => creep.ticksToLive);
        if(living.length == 0) return '-';
        return _.min(living, (creep) => creep.ticksToLive).ticksToLive;
    },

    pad: function(value, width){
        var text = String(value);
        while(text.length < width) text += ' ';
        return text;
    },

    // Call once per tick, at the end of the loop. Cheap: two additions, plus a snapshot every sample_interval.
    record: function(spawn){
        var telemetry = Memory.telemetry = Memory.telemetry || {};
        telemetry.cpu_sum = (telemetry.cpu_sum || 0) + Game.cpu.getUsed();
        telemetry.cpu_ticks = (telemetry.cpu_ticks || 0) + 1;

        if(Game.time % this.sample_interval != 0) return;

        var controller = spawn.room.controller;
        telemetry.samples = telemetry.samples || [];
        telemetry.samples.push({
            time: Game.time,
            harvested: telemetry.harvested || 0,
            spent: telemetry.spent || 0,
            level: controller ? controller.level : 0,
            progress: controller ? controller.progress : 0,
            cpu_sum: telemetry.cpu_sum,
            cpu_ticks: telemetry.cpu_ticks
        });

        while(telemetry.samples.length > this.samples_kept) telemetry.samples.shift();
    },

    telemetry_lines: function(spawn){
        var telemetry = Memory.telemetry || {};
        var samples = telemetry.samples || [];

        if(samples.length < 2){
            return ['Telemetry: collecting data (needs ' + (this.sample_interval * 2) + ' ticks)'];
        }

        var oldest = samples[0];
        var newest = samples[samples.length - 1];
        var span = newest.time - oldest.time;

        var income = (newest.harvested - oldest.harvested) / span;
        var spending = (newest.spent - oldest.spent) / span;
        var average_cpu = (newest.cpu_sum - oldest.cpu_sum) / Math.max(1, newest.cpu_ticks - oldest.cpu_ticks);

        var lines = [];
        lines.push('Telemetry (last ' + span + ' ticks)');
        lines.push('  Energy harvested: ' + income.toFixed(1) + '/tick   Spent on creeps: ' + spending.toFixed(1) + '/tick');

        var controller = spawn.room.controller;
        var same_level = _.filter(samples, (sample) => controller && sample.level == controller.level);

        if(controller && same_level.length >= 2){
            var first = same_level[0];
            var last = same_level[same_level.length - 1];
            var upgrade_rate = (last.progress - first.progress) / (last.time - first.time);
            var remaining = controller.progressTotal - controller.progress;
            var eta = upgrade_rate > 0 ? Math.ceil(remaining / upgrade_rate) + ' ticks' : 'no progress';
            var share = income > 0 ? Math.round(upgrade_rate / income * 100) : 0;

            lines.push('  Upgrade rate: ' + upgrade_rate.toFixed(1) + '/tick (' + share + '% of income)' +
                       '   ETA to RCL ' + (controller.level + 1) + ': ' + eta);
        }
        else{
            lines.push('  Upgrade rate: collecting (the controller levelled up recently)');
        }

        lines.push('  CPU average: ' + average_cpu.toFixed(2) + '/tick   Bucket: ' + Game.cpu.bucket);

        var profile = _.sortBy(_.pairs(global.cpu_profile || {}), (pair) => -pair[1]);
        lines.push('  CPU by section: ' + _.map(profile, (pair) => pair[0] + ' ' + pair[1].toFixed(2)).join('   '));

        return lines;
    },

    report: function(spawn){
        if(Game.time % this.report_interval != 0) return;

        var room = spawn.room;
        var level = spawner.get_level(spawn);
        var next_role = spawner.next_spawn_role(spawn, level);
        var lines = [];

        lines.push('========== Tick ' + Game.time + ' ==========');
        lines.push('Level: ' + level + ' of ' + (spawner.levels.length - 1) +
                   '   Complete: ' + spawner.level_complete(spawn, level));

        if(level < spawner.levels.length - 1){
            lines.push('Next level needs ' + spawner.levels[level + 1].energy + ' energy capacity (room has ' +
                       room.energyCapacityAvailable + ')');
        }

        lines.push('Spawn energy: ' + room.energyAvailable + '/' + room.energyCapacityAvailable +
                   '   Spawning: ' + (spawn.spawning ? spawn.spawning.name + ' (' + spawn.spawning.remainingTime + ' ticks left)' : 'no') +
                   '   Next role: ' + (next_role || 'none'));

        lines.push('');
        lines.push(this.pad('Role', 13) + this.pad('Alive', 7) + this.pad('At level', 10) +
                   this.pad('Target', 8) + 'Lowest TTL');

        for(var i = 0; i < this.roles.length; i++){
            var role = this.roles[i];
            lines.push(this.pad(role, 13) +
                       this.pad(cache.creeps_of_role(role).length, 7) +
                       this.pad(spawner.amount_of_this_role(role, level), 10) +
                       this.pad(this.target_for_role(spawn, level, role), 8) +
                       this.lowest_ticks_to_live(role));
        }
        lines.push('Total creeps: ' + Object.keys(Game.creeps).length);

        lines.push('');
        var target_sources = spawner.target_sources(spawn, level);
        lines.push('Sources harvested: ' + target_sources.length + ' of ' + cache.find(room, FIND_SOURCES).length);
        for(var s = 0; s < target_sources.length; s++){
            var source = target_sources[s];
            var harvesters_on_source = _.filter(cache.creeps_of_role('harvester'), (creep) => creep.memory.source == source.id).length;
            var carriers_on_source = _.filter(cache.creeps_of_role('carrier'), (creep) => creep.memory.source == source.id).length;
            var source_container = require('sources').find_container(source);

            lines.push('  Source at ' + source.pos.x + ',' + source.pos.y +
                       ': energy ' + source.energy + '/' + source.energyCapacity +
                       ', harvesters ' + harvesters_on_source + '/' + spawner.harvesters_for_source(source, level) +
                       ', carriers ' + carriers_on_source +
                       ', container ' + (source_container ? source_container.store[RESOURCE_ENERGY] + '/2000' : 'none'));
        }

        var built_silos = silos.find_built(room);
        var silo_energy = _.sum(built_silos, (silo) => silo.store[RESOURCE_ENERGY]);
        var silo_capacity = _.sum(built_silos, (silo) => silo.store.getCapacity(RESOURCE_ENERGY));
        lines.push('');
        lines.push('Silos built: ' + built_silos.length + '   Planned: ' + silos.find_planned(room).length +
                   '   Energy stored: ' + silo_energy + '/' + silo_capacity);

        var construction_sites = cache.find(room, FIND_MY_CONSTRUCTION_SITES);
        lines.push('Construction sites: ' + construction_sites.length +
                   ' (progress ' + _.sum(construction_sites, 'progress') + '/' + _.sum(construction_sites, 'progressTotal') + ')');

        if(room.controller){
            lines.push('Controller: RCL ' + room.controller.level +
                       '   Progress: ' + room.controller.progress + '/' + room.controller.progressTotal +
                       '   Downgrade in: ' + room.controller.ticksToDowngrade + ' ticks' +
                       (room.controller.safeMode ? '   SAFE MODE ' + room.controller.safeMode + ' ticks' : ''));
        }

        lines.push('Dropped energy on ground: ' + _.sum(room.find(FIND_DROPPED_RESOURCES, {
            filter: (resource) => resource.resourceType == RESOURCE_ENERGY
        }), 'amount'));

        lines.push('Expansion target: ' + ((Memory.expansion && Memory.expansion.target) || 'none') +
                   '   Group: ' + ((Memory.expansion && Memory.expansion.group) ? Memory.expansion.group.phase : 'none') +
                   '   Captured: ' + ((Memory.expansion && Memory.expansion.captured) || []).length +
                   '   GCL: ' + Game.gcl.level);
        lines.push('Avoided rooms: ' + (_.map(Memory.avoid || {}, function(entry, name){
            return name + ' (' + entry.reason + ', ' + Math.max(0, entry.until - Game.time) + ' ticks)';
        }).join(', ') || 'none'));

        lines.push('');
        lines = lines.concat(this.telemetry_lines(spawn));

        console.log(lines.join('\n'));
    }
};

module.exports = status;